"""Voice-note transcription (Journal, §12.5.7): English and Hausa speech → text.

Separate from recitation checking: the Quran model only knows Quranic Arabic, so notes use the
multilingual Whisper (openai/whisper-small, MIT). The audio arrives from the API (never from the
app directly), is decoded in memory and discarded after transcription (§5.4).
"""

import asyncio
import logging
import shutil
import subprocess
import threading
from pathlib import Path
from typing import Any

log = logging.getLogger("tadabbur.speech")

SAMPLE_RATE = 16_000
WINDOW_S = 30  # Whisper's context
MAX_AUDIO_S = 5 * 60
LANGUAGES = {"en": "english", "ha": "hausa", "ar": "arabic"}


def default_notes_model() -> str:
    """Safetensors snapshot baked into the image (infra/*.Dockerfile)."""
    return str(Path(__file__).resolve().parents[3] / ".cache/models/whisper-small")


def decode_to_pcm16(data: bytes, max_seconds: int = MAX_AUDIO_S) -> bytes:
    """Any container ffmpeg reads (m4a/AAC from phones, webm from the web) → 16 kHz mono PCM16."""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("ffmpeg is not installed")
    out = subprocess.run(
        [
            ffmpeg,
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            "pipe:0",
            "-t",
            str(max_seconds),
            # Phones often record speech quietly (measured: peaks at 13% of full scale); level it
            # so Whisper hears words instead of near-silence. dynaudnorm only lifts quiet parts.
            "-af",
            "dynaudnorm=f=250:g=15:p=0.9",
            "-f",
            "s16le",
            "-ac",
            "1",
            "-ar",
            str(SAMPLE_RATE),
            "pipe:1",
        ],
        input=data,
        capture_output=True,
        timeout=120,
        check=False,
    )
    if out.returncode != 0:
        raise ValueError(f"could not decode audio: {out.stderr.decode()[:200]}")
    return out.stdout


# What Whisper says when it hears (almost) nothing: never shown as a transcript.
HALLUCINATIONS = {
    "you",
    "thank you",
    "thanks for watching",
    "thank you for watching",
    "bye",
    "subtitles by the amara.org community",
}


def _clean(text: str) -> str:
    return "".join(ch for ch in text.lower() if ch.isalnum() or ch == " ").strip()


def is_hallucination(text: str) -> bool:
    return _clean(text) in HALLUCINATIONS or not _clean(text)


def has_speech(pcm: bytes, floor: int = 400) -> bool:
    """Any 100 ms window loud enough to be speech (after levelling)."""
    import array
    import math

    a = array.array("h", pcm[: len(pcm) // 2 * 2])
    win = SAMPLE_RATE // 10
    for i in range(0, max(1, len(a) - win + 1), win):
        part = a[i : i + win]
        if part and math.sqrt(sum(x * x for x in part) / len(part)) >= floor:
            return True
    return False


def windows(pcm: bytes, seconds: int = WINDOW_S) -> list[bytes]:
    step = seconds * SAMPLE_RATE * 2
    return [pcm[i : i + step] for i in range(0, len(pcm), step)] or [b""]


class NotesTranscriber:
    """Loaded once in a background thread so start-up and /readyz are not delayed."""

    def __init__(self, model_id: str) -> None:
        self.model_id = model_id
        self.error: str | None = None
        self._ready = False
        self._lock = threading.Lock()
        if Path(model_id).exists():
            threading.Thread(target=self._load, daemon=True).start()
        else:
            self.error = "notes model not installed"

    def _load(self) -> None:
        from .engines import LOAD_LOCK  # shared with the Quran model: they load in turn

        try:
            with LOAD_LOCK:
                self._load_model()
        except Exception as e:  # the notes endpoint reports it instead of waiting forever
            self.error = f"{type(e).__name__}: {e}"[:500]
            log.exception("notes model failed to load")

    def _load_model(self) -> None:
        import torch
        from transformers import WhisperForConditionalGeneration, WhisperProcessor

        device = "cuda:0" if torch.cuda.is_available() else "cpu"
        dtype = torch.float16 if device.startswith("cuda") else torch.float32
        log.info("loading notes model %s on %s", self.model_id, device)
        model = WhisperForConditionalGeneration.from_pretrained(
            self.model_id, use_safetensors=True, dtype=dtype
        )
        self._processor: Any = WhisperProcessor.from_pretrained(self.model_id)
        self._model = model.to(device).eval()
        self._torch, self._device, self._dtype = torch, device, dtype
        self._ready = True
        log.info("notes model ready")

    def is_ready(self) -> bool:
        return self._ready

    def _run(self, pcm: bytes, language: str | None) -> str:
        import numpy as np

        torch = self._torch
        parts: list[str] = []
        for chunk in windows(pcm):
            if len(chunk) < SAMPLE_RATE // 2:  # under 0.25 s: nothing to hear
                continue
            audio = np.frombuffer(chunk, dtype=np.int16).astype(np.float32) / 32768.0
            feats = self._processor(audio, sampling_rate=SAMPLE_RATE, return_tensors="pt")
            feats = feats.input_features.to(self._device, dtype=self._dtype)
            kw: dict[str, Any] = {"task": "transcribe", "max_new_tokens": 440}
            if language in LANGUAGES:
                kw["language"] = LANGUAGES[language]
            with self._lock, torch.inference_mode():
                ids = self._model.generate(feats, **kw)
            parts.append(self._processor.batch_decode(ids, skip_special_tokens=True)[0].strip())
        text = " ".join(p for p in parts if p)
        return "" if is_hallucination(text) else text

    async def transcribe(self, audio: bytes, language: str | None) -> str:
        if not self._ready:
            raise RuntimeError(self.error or "notes model still loading")
        loop = asyncio.get_running_loop()
        pcm = await loop.run_in_executor(None, decode_to_pcm16, audio)
        if not has_speech(pcm):
            return ""  # silence: nothing to transcribe (the API reports status "empty")
        return await loop.run_in_executor(None, self._run, pcm, language)
