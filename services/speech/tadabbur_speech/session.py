"""One recitation session: audio in, word events out (§11.1). Pure logic, no network, so it is
tested directly. Audio lives only in memory and is dropped when the session ends (§5.4)."""

import math
import time
from dataclasses import dataclass, field
from typing import Any, Literal, cast

from tadabbur_quran_text import align_tokens, locate_start, tokenise

from .engines import SAMPLE_RATE, ASREngine

BYTES_PER_SEC = 2 * SAMPLE_RATE
STEP_SEC = 1.0  # re-transcribe after this much new audio
SEGMENT_SEC = 20.0  # start a fresh segment after this much audio (Whisper's window is 30 s)
LOOKAHEAD = 12  # expected words considered beyond what has been heard
SPEECH_RMS = 300  # simple energy gate; Silero VAD replaces this on the GPU image (DECISIONS)


@dataclass(frozen=True)
class ExpectedWord:
    index: int
    verse_key: str
    position: int  # 1-based position within the ayah (Quran Foundation word position)
    word_id: int | None
    text_uthmani: str
    normalised: str


@dataclass
class Decided:
    status: Literal["correct", "wrong", "skipped"]
    heard: str | None
    confidence: float


@dataclass
class Session:
    engine: ASREngine
    expected: list[ExpectedWord]
    mode: Literal["hidden", "follow"] = "hidden"
    step_sec: float = STEP_SEC
    started: float = field(default_factory=time.monotonic)
    decided: dict[int, Decided] = field(default_factory=dict)
    extras: list[dict[str, Any]] = field(default_factory=list)
    latencies_ms: list[float] = field(default_factory=list)
    _audio: bytearray = field(default_factory=bytearray)
    _since_step: int = 0
    _seg_start: int = 0  # expected index where the current audio segment begins
    _located: bool = False
    _last_chunk_at: float = 0.0

    def _t_ms(self) -> int:
        return int((time.monotonic() - self.started) * 1000)

    async def feed(self, pcm: bytes) -> list[dict[str, Any]]:
        """Add ~250 ms of 16 kHz mono PCM16; returns any events that became certain."""
        self._audio += pcm
        self._since_step += len(pcm)
        self._last_chunk_at = time.monotonic()
        if self._since_step < self.step_sec * BYTES_PER_SEC or not _has_speech(self._audio):
            return []
        self._since_step = 0
        events = await self._step(final=False)
        if len(self._audio) >= SEGMENT_SEC * BYTES_PER_SEC:
            events += await self._close_segment()
        return events

    async def finish(self) -> list[dict[str, Any]]:
        events = await self._step(final=True) if self._audio else []
        self._audio.clear()  # nothing is kept unless the user opted in to saving audio
        return [*events, self.summary()]

    async def _close_segment(self) -> list[dict[str, Any]]:
        events = await self._step(final=True)
        self._seg_start = self._frontier()
        self._audio.clear()
        return events

    def _frontier(self) -> int:
        return max(self.decided, default=self._seg_start - 1) + 1

    async def _step(self, *, final: bool) -> list[dict[str, Any]]:
        heard_text = await self.engine.transcribe(bytes(self._audio))
        heard = _norm_tokens(heard_text)
        if not heard:
            return []
        exp_tokens = [w.normalised for w in self.expected]
        if not self._located:
            # Reciter may start mid-range: begin there instead of marking earlier words skipped.
            self._seg_start = (
                locate_start(exp_tokens, heard) if self._seg_start == 0 else self._seg_start
            )
            self._located = True
        window = self.expected[self._seg_start : self._seg_start + len(heard) + LOOKAHEAD]
        # Ending early is not a mistake: unrecited words stay pending even on finish.
        ops = align_tokens([w.normalised for w in window], heard, final=False)

        # Words are certain once one more word has been heard after them (or the session ends).
        last_heard = max((o.heard for o in ops if o.heard is not None), default=-1)
        events: list[dict[str, Any]] = []
        for o in ops:
            if o.status in ("pending",):
                continue
            if not final and o.heard is not None and o.heard >= last_heard:
                continue
            if o.status == "extra":
                if final or (o.heard is not None and o.heard < last_heard):
                    key = (self._seg_start, o.heard)
                    if key not in {(e["_seg"], e["_h"]) for e in self.extras}:
                        ev = {
                            "type": "word",
                            "status": "extra",
                            "index": None,
                            "heard": heard[o.heard] if o.heard is not None else None,
                            "expected": None,
                            "confidence": 1.0,
                            "t_ms": self._t_ms(),
                            "_seg": self._seg_start,
                            "_h": o.heard,
                        }
                        self.extras.append(ev)
                        events.append({k: v for k, v in ev.items() if not k.startswith("_")})
                continue
            assert o.expected is not None
            w = window[o.expected]
            if w.index in self.decided:
                continue
            status = cast(
                Literal["correct", "wrong", "skipped"], o.status
            )  # pending/extra handled above
            self.decided[w.index] = Decided(
                status, heard[o.heard] if o.heard is not None else None, o.similarity
            )
            self.latencies_ms.append((time.monotonic() - self._last_chunk_at) * 1000)
            events.append(self._word_event(w))
        if events and self.mode == "follow":
            events.append(
                {"type": "position", "verse_key": self.expected[self._frontier() - 1].verse_key}
            )
        return events

    def _word_event(self, w: ExpectedWord) -> dict[str, Any]:
        d = self.decided[w.index]
        return {
            "type": "word",
            "index": w.index,
            "verse_key": w.verse_key,
            "position": w.position,
            "status": d.status,
            "heard": d.heard,
            "expected": w.text_uthmani,
            "confidence": round(d.confidence, 3),
            "t_ms": self._t_ms(),
        }

    def summary(self) -> dict[str, Any]:
        total = len(self.decided)
        correct = sum(d.status == "correct" for d in self.decided.values())
        mistakes = [
            {
                "index": i,
                "verse_key": self.expected[i].verse_key,
                "position": self.expected[i].position,
                "word_id": self.expected[i].word_id,
                "type": d.status,
                "heard": d.heard,
                "expected": self.expected[i].text_uthmani,
                "confidence": round(d.confidence, 3),
            }
            for i, d in sorted(self.decided.items())
            if d.status != "correct"
        ] + [
            {
                "index": None,
                "verse_key": None,
                "position": None,
                "word_id": None,
                "type": "extra",
                "heard": e["heard"],
                "expected": None,
                "confidence": 1.0,
            }
            for e in self.extras
        ]
        return {
            "type": "summary",
            "accuracy": round(100 * correct / total, 1) if total else 0.0,
            "words_total": total,
            "words_correct": correct,
            "mistakes": mistakes,
            "latency_ms_p50": _pct(self.latencies_ms, 50),
            "latency_ms_p95": _pct(self.latencies_ms, 95),
        }


def _norm_tokens(text: str) -> list[str]:
    return tokenise(text)


def _has_speech(pcm: bytearray | bytes) -> bool:
    if len(pcm) < 2:
        return False
    tail = memoryview(pcm)[-BYTES_PER_SEC:]  # the last second
    n = len(tail) // 2
    total = 0
    for i in range(0, n, 8):  # sample every 8th value: cheap and good enough for a gate
        v = int.from_bytes(tail[2 * i : 2 * i + 2], "little", signed=True)
        total += v * v
    return math.sqrt(total / max(1, n // 8)) >= SPEECH_RMS


def _pct(values: list[float], p: int) -> float | None:
    if not values:
        return None
    s = sorted(values)
    return round(s[min(len(s) - 1, round(p / 100 * (len(s) - 1)))], 1)
