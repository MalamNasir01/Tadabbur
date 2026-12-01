"""ASR engines behind one interface (§6): Whisper Quran (MVP), NeMo (phase 2), Mock."""

import asyncio
import logging
import threading
from pathlib import Path
from typing import Any, Protocol

log = logging.getLogger("tadabbur.speech")

SAMPLE_RATE = 16_000


class ASREngine(Protocol):
    name: str
    model_version: str

    def is_ready(self) -> bool: ...

    async def transcribe(self, pcm16_mono_16k: bytes) -> str: ...


class MockEngine:
    """Scripted transcripts, so the Recite flow works with no model. The transcript grows with the
    audio received (one word per `words_per_second`), like a real streaming recogniser."""

    name = "mock"
    model_version = "mock"

    def __init__(self, script: str = "", words_per_second: float = 2.0) -> None:
        self.script = script
        self.words_per_second = words_per_second

    def is_ready(self) -> bool:
        return True

    async def transcribe(self, pcm16_mono_16k: bytes) -> str:
        seconds = len(pcm16_mono_16k) / (2 * SAMPLE_RATE)
        words = self.script.split()
        return " ".join(words[: int(seconds * self.words_per_second)])


class WhisperQuranEngine:
    """`tarteel-ai/whisper-base-ar-quran` (Apache-2.0) via 🤗 transformers. Loaded once in the
    background at start-up; `/readyz` reports 503 until it's in memory (GPU on Cloud Run)."""

    name = "whisper"

    def __init__(self, model_id: str, device: str = "auto") -> None:
        self.model_version = Path(model_id).name if Path(model_id).exists() else model_id
        self._model_id = model_id
        self._device = device
        self._pipe: Any = None
        self.error: str | None = None
        self._lock = threading.Lock()
        threading.Thread(target=self._load, daemon=True).start()

    def _load(self) -> None:
        try:
            import torch
            from transformers import pipeline

            device = self._device
            if device == "auto":
                device = "cuda:0" if torch.cuda.is_available() else "cpu"
            log.info("loading %s on %s", self._model_id, device)
            self._pipe = pipeline(
                "automatic-speech-recognition",
                model=self._model_id,
                device=device,
                torch_dtype=torch.float16 if device.startswith("cuda") else torch.float32,
                # Never unpickle weights: safetensors only (DECISIONS #37).
                model_kwargs={"use_safetensors": True},
            )
            log.info("model ready")
        except Exception as e:  # surface it: /readyz reports the error instead of "loading" forever
            self.error = f"{type(e).__name__}: {e}"[:500]
            log.exception("model failed to load")

    def is_ready(self) -> bool:
        return self._pipe is not None

    def _run(self, pcm: bytes) -> str:
        import numpy as np

        audio = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
        with self._lock:  # one inference at a time per instance; concurrency is tuned on Cloud Run
            out = self._pipe(
                {"raw": audio, "sampling_rate": SAMPLE_RATE},
                generate_kwargs={"language": "arabic", "task": "transcribe"},
            )
        return str(out["text"]).strip()

    async def transcribe(self, pcm16_mono_16k: bytes) -> str:
        if not self.is_ready():
            raise RuntimeError("model still loading")
        return await asyncio.get_running_loop().run_in_executor(None, self._run, pcm16_mono_16k)


# Safetensors conversion of the official weights (ml/models/convert_whisper.sh); baked into the
# GPU image at the same relative path.
LOCAL_MODEL = Path(__file__).resolve().parents[3] / ".cache" / "models" / "whisper-base-ar-quran"


def default_model() -> str:
    return (
        str(LOCAL_MODEL)
        if (LOCAL_MODEL / "model.safetensors").exists()
        else "tarteel-ai/whisper-base-ar-quran"
    )


def get_engine(name: str, model_id: str | None = None) -> ASREngine:
    model_id = model_id or default_model()
    if name == "mock":
        return MockEngine()
    if name == "whisper":
        return WhisperQuranEngine(model_id)
    raise NotImplementedError(f"ASR engine '{name}' is not available yet (NeMo: M6)")
