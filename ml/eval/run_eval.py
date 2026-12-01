"""Evaluation harness (CLAUDE.md §11.1): WER, mistake-detection precision/recall/F1, latency.

    uv run python ml/eval/fetch_everyayah.py          # once (approved small set, git-ignored)
    uv run python ml/eval/run_eval.py [--engine whisper|mock] [--step 2.0]

Mistakes are injected at AYAH level with real audio (word-level injection needs word timestamps;
see README). Every session still runs through the production streaming code (Session.feed).
"""

import argparse
import asyncio
import json
import statistics
import sys
import time
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
AUDIO = ROOT / ".cache" / "eval" / "audio"
FIXTURE = ROOT / ".cache" / "quran" / "launch_scope.json"
RESULTS = Path(__file__).resolve().parent / "results"
SURAHS = {1: 7, 103: 3, 112: 4, 113: 5, 114: 6}
# Replacement ayah used for "wrong ayah" injection, from a different surah.
SWAP_FROM = {1: "114:4", 103: "112:2", 112: "103:2", 113: "1:5", 114: "113:2"}


@dataclass
class Clip:
    verse_key: str
    pcm: bytes  # 16 kHz mono PCM16


def load_pcm(path: Path) -> bytes:
    import numpy as np
    import soundfile as sf
    import torch
    import torchaudio.functional as F

    data, sr = sf.read(str(path), dtype="float32", always_2d=True)
    mono = torch.from_numpy(data.mean(axis=1))
    audio = F.resample(mono, sr, 16000).clamp(-1, 1).numpy()
    return (audio * 32767).astype(np.int16).tobytes()


class Timed:
    """Wraps an engine to record how long each transcription takes."""

    def __init__(self, inner: Any) -> None:
        self.inner, self.name, self.model_version = inner, inner.name, inner.model_version
        self.times_ms: list[float] = []

    def is_ready(self) -> bool:
        return bool(self.inner.is_ready())

    async def transcribe(self, pcm: bytes) -> str:
        t = time.perf_counter()
        out = await self.inner.transcribe(pcm)
        self.times_ms.append((time.perf_counter() - t) * 1000)
        return str(out)


_ORTHO = str.maketrans(
    {
        "ٱ": "ا",
        "آ": "ا",
        "أ": "ا",
        "إ": "ا",
        "ى": "ي",
        "ؤ": "و",
        "ئ": "ي",
        "\u0670": None,
        "\u0653": None,
        "\u0654": None,
        "\u0655": None,
    }
)


def diac_tokens(text: str) -> list[str]:
    """Words with harakat kept, spelling conventions unified (for diacritised WER)."""
    from tadabbur_quran_text import normalise

    return normalise(text, strip_tashkeel=False).translate(_ORTHO).split()


def expected_words(fixture: dict[str, Any], keys: list[str]) -> list[Any]:
    from tadabbur_quran_text import tokenise
    from tadabbur_speech.session import ExpectedWord

    by_key = {a["verse_key"]: a for a in fixture["ayahs"]}
    out: list[ExpectedWord] = []
    for k in keys:
        for w in by_key[k]["words"]:
            norm = tokenise(w["text_uthmani"])
            out.append(
                ExpectedWord(len(out), k, w["position"], w["id"], w["text_uthmani"], " ".join(norm))
            )
    return out


async def run_session(
    engine: Any, expected: list[Any], audio: bytes, step: float
) -> dict[int, str]:
    from tadabbur_speech.session import Session

    s = Session(engine=engine, expected=expected, step_sec=step)
    chunk = 8000  # 250 ms
    for i in range(0, len(audio), chunk):
        await s.feed(audio[i : i + chunk])
    await s.finish()
    return {i: d.status for i, d in s.decided.items()}


def pct(v: list[float], p: float) -> float:
    s = sorted(v)
    return round(s[min(len(s) - 1, round(p * (len(s) - 1)))], 1) if s else 0.0


async def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--engine", default="whisper", choices=["whisper", "mock"])
    ap.add_argument(
        "--step", type=float, default=2.0, help="seconds of new audio between transcriptions"
    )
    args = ap.parse_args()

    from tadabbur_quran_text import align_tokens, tokenise
    from tadabbur_speech.engines import get_engine

    fixture = json.loads(FIXTURE.read_text("utf-8"))
    engine = Timed(get_engine(args.engine))
    print(f"loading {engine.model_version} …", file=sys.stderr)
    while not engine.is_ready():
        if getattr(engine.inner, "error", None):
            print(f"model failed to load: {engine.inner.error}", file=sys.stderr)
            return 1
        await asyncio.sleep(0.5)

    reciters = sorted(p.name for p in AUDIO.iterdir() if p.is_dir())
    clips: dict[tuple[str, str], bytes] = {}
    for r in reciters:
        for s, n in SURAHS.items():
            for a in range(1, n + 1):
                clips[(r, f"{s}:{a}")] = load_pcm(AUDIO / r / f"{s:03d}{a:03d}.mp3")

    # A. Word error rate on single, correctly recited ayahs.
    errs = total = errs_diac = 0
    by_key = {a["verse_key"]: a for a in fixture["ayahs"]}
    for (_reciter, k), pcm in clips.items():
        heard_raw = await engine.transcribe(pcm)
        exp = tokenise(by_key[k]["text_uthmani"])
        ops = align_tokens(exp, tokenise(heard_raw), final=True)
        errs += sum(o.status in ("wrong", "skipped", "extra") for o in ops)
        total += len(exp)
        # Diacritised: same alignment, but a word only counts as right if its vowel marks match
        # too. Spelling conventions (Uthmani wasla/dagger alef vs. modern spelling) are unified.
        exp_d, heard_d = diac_tokens(by_key[k]["text_uthmani"]), diac_tokens(heard_raw)
        for o in align_tokens(exp, tokenise(heard_raw), final=True):
            if (
                o.status != "correct"
                or o.expected is None
                or o.heard is None
                or exp_d[o.expected] != heard_d[o.heard]
            ):
                errs_diac += 1
    wer = round(100 * errs / total, 1)
    wer_diac = round(100 * errs_diac / total, 1)

    # B. Mistake detection through the streaming pipeline.
    tp = fp = fn = tn = 0
    sessions = 0
    for r in reciters:
        for s, n in SURAHS.items():
            keys = [f"{s}:{a}" for a in range(1, n + 1)]
            mid = keys[len(keys) // 2]
            variants = {
                "correct": [clips[(r, k)] for k in keys],
                "skip": [clips[(r, k)] for k in keys if k != mid],
                "wrong": [clips[(r, SWAP_FROM[s])] if k == mid else clips[(r, k)] for k in keys],
            }
            exp = expected_words(fixture, keys)
            for name, parts in variants.items():
                decided = await run_session(engine, exp, b"".join(parts), args.step)
                sessions += 1
                for w in exp:
                    truth = name != "correct" and w.verse_key == mid
                    flagged = decided.get(w.index) in ("wrong", "skipped")
                    tp += truth and flagged
                    fp += (not truth) and flagged
                    fn += truth and not flagged
                    tn += (not truth) and not flagged
    precision = round(100 * tp / (tp + fp), 1) if tp + fp else 100.0
    recall = round(100 * tp / (tp + fn), 1) if tp + fn else 0.0
    f1 = round(2 * precision * recall / (precision + recall), 1) if precision + recall else 0.0

    t = engine.times_ms
    result = {
        "date": date.today().isoformat(),
        "engine": engine.model_version,
        "hardware": "CPU (developer Mac, Intel i7-8569U)" if args.engine == "whisper" else "mock",
        "reciters": reciters,
        "ayahs": sum(SURAHS.values()),
        "wer_percent": wer,
        "diacritised_wer_percent": wer_diac,
        "detection": {
            "precision": precision,
            "recall": recall,
            "f1": f1,
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "tn": tn,
            "sessions": sessions,
        },
        "inference_ms": {
            "p50": pct(t, 0.5),
            "p95": pct(t, 0.95),
            "mean": round(statistics.mean(t), 1),
            "calls": len(t),
        },
        "step_sec": args.step,
    }
    RESULTS.mkdir(exist_ok=True)
    out = RESULTS / f"{args.engine}-{result['date']}.json"
    out.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
