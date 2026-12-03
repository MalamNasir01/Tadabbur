"""ASR engines behind one interface (§6): Whisper Quran (MVP), NeMo (phase 2), Mock."""

import asyncio
import logging
import threading
from pathlib import Path
from typing import Any, Protocol

log = logging.getLogger("tadabbur.speech")

SAMPLE_RATE = 16_000

# transformers' imports and from_pretrained() are not thread-safe (shared lazy modules and a
# global "empty weights" init): the Quran and voice-note models load one after the other.
LOAD_LOCK = threading.Lock()


class ASREngine(Protocol):
    name: str
    model_version: str

    def is_ready(self) -> bool: ...

    async def transcribe(self, pcm16_mono_16k: bytes) -> str: ...


class MockEngine:
    """Scripted transcripts, so the Recite flow works with no model. The transcript grows with the
    audio received (one word per `words_per_second`), like a real recogniser, and carries on from
    where it was when a new segment starts (shorter buffer than last time). One per session."""

    name = "mock"
    model_version = "mock"

    def __init__(self, script: str = "", words_per_second: float = 2.0) -> None:
        self.script = script
        self.words_per_second = words_per_second
        self._base = 0
        self._last_len = 0
        self._last_count = 0

    def is_ready(self) -> bool:
        return True

    async def transcribe(self, pcm16_mono_16k: bytes) -> str:
        if len(pcm16_mono_16k) < self._last_len:  # a new segment began
            self._base += self._last_count
        self._last_len = len(pcm16_mono_16k)
        seconds = _speech_seconds(pcm16_mono_16k)  # silence produces no words
        words = self.script.split()[self._base :]
        self._last_count = min(len(words), int(seconds * self.words_per_second))
        return " ".join(words[: self._last_count])


def _speech_seconds(pcm: bytes, rms_floor: int = 300) -> float:
    """Seconds of audible audio, counted in 250 ms windows (for the mock only)."""
    win = SAMPLE_RATE // 4 * 2
    loud = 0
    for i in range(0, len(pcm) - win + 1, win):
        part = memoryview(pcm)[i : i + win]
        n = len(part) // 2
        total = sum(
            int.from_bytes(part[2 * k : 2 * k + 2], "little", signed=True) ** 2
            for k in range(0, n, 16)
        )
        loud += (total / max(1, n // 16)) ** 0.5 >= rms_floor
    return loud * 0.25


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
            with LOAD_LOCK:
                self._load_model()
        except Exception as e:  # surface it: /readyz reports the error instead of "loading" forever
            self.error = f"{type(e).__name__}: {e}"[:500]
            log.exception("model failed to load")

    def _load_model(self) -> None:
        import torch
        from transformers import WhisperForConditionalGeneration, WhisperProcessor

        device = self._device
        if device == "auto":
            device = "cuda:0" if torch.cuda.is_available() else "cpu"
        if device == "cpu":
            _cap_cpu_threads(torch)
        log.info("loading %s on %s", self._model_id, device)
        dtype = torch.float16 if device.startswith("cuda") else torch.float32
        # Never unpickle weights: safetensors only (DECISIONS #37).
        model = WhisperForConditionalGeneration.from_pretrained(
            self._model_id, use_safetensors=True, dtype=dtype
        )
        processor: Any = WhisperProcessor.from_pretrained(self._model_id)
        self._processor = processor
        self._model = model.to(device).eval()
        self._torch, self._torch_device, self._dtype = torch, device, dtype
        tok = processor.tokenizer
        # <|startoftranscript|><|ar|><|transcribe|><|notimestamps|>: the fine-tune's own
        # generation config predates language settings, so the prompt is given explicitly.
        self._prompt = [
            tok.convert_tokens_to_ids(t)
            for t in ("<|startoftranscript|>", "<|ar|>", "<|transcribe|>", "<|notimestamps|>")
        ]
        self._eos = tok.eos_token_id
        self._pipe = True  # ready marker
        log.info("model ready")

    def is_ready(self) -> bool:
        return self._pipe is not None

    MAX_TOKENS = 224

    def _run(self, pcm: bytes) -> str:
        """Encoder once, then greedy decoding with a KV cache. transformers' generate() resets
        use_cache to this fine-tune's default (False), which was ~30x slower (DECISIONS #38)."""
        import numpy as np

        torch = self._torch
        audio = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
        feats = self._processor(
            audio, sampling_rate=SAMPLE_RATE, return_tensors="pt"
        ).input_features
        feats = feats.to(self._torch_device, dtype=self._dtype)
        with self._lock, torch.inference_mode():
            enc = self._model.model.encoder(feats).last_hidden_state
            ids = torch.tensor([self._prompt], device=self._torch_device)
            past = None
            out: list[int] = []
            step = ids
            for _ in range(self.MAX_TOKENS):
                o = self._model(
                    encoder_outputs=(enc,),
                    decoder_input_ids=step,
                    past_key_values=past,
                    use_cache=True,
                )
                past = o.past_key_values
                nxt = int(o.logits[0, -1].argmax())
                if nxt == self._eos:
                    break
                out.append(nxt)
                step = torch.tensor([[nxt]], device=self._torch_device)
        return str(self._processor.tokenizer.decode(out, skip_special_tokens=True)).strip()

    async def transcribe(self, pcm16_mono_16k: bytes) -> str:
        if not self.is_ready():
            raise RuntimeError("model still loading")
        return await asyncio.get_running_loop().run_in_executor(None, self._run, pcm16_mono_16k)


def _cap_cpu_threads(torch: Any) -> None:
    """PyTorch sizes its thread pool from the host's cores, not the container's share; on Cloud
    Run that oversubscribes the 4 vCPUs and slows every step. TORCH_THREADS overrides."""
    import os

    affinity = getattr(os, "sched_getaffinity", None)  # Linux only
    cores = len(affinity(0)) if affinity else (os.cpu_count() or 4)
    want = int(os.environ.get("TORCH_THREADS") or 0) or cores
    if torch.get_num_threads() != want:
        torch.set_num_threads(max(1, want))
    log.info("torch threads: %d", torch.get_num_threads())


def _cuda_available() -> bool:
    try:
        import torch
    except ImportError:  # CI and mock setups have no torch
        return False
    return bool(torch.cuda.is_available())


class NemoEngine:
    """NVIDIA NeMo FastConformer (hybrid RNNT/CTC), e.g. our fine-tune of
    `stt_ar_fastconformer_hybrid_large_pcd_v1.0` on Quran recitation (ml/notebooks). Phase 2.

    Runs in the NeMo GPU container (ASR_ENGINE=nemo, NEMO_MODEL=gs://… or a local .nemo path,
    downloaded at build time). Same interface as Whisper, so alignment, sessions and the app
    don't change. `.nemo` archives must come from our own training runs (they are tar files of
    config + weights; only load ones we produced and checksummed, like DECISIONS #37)."""

    name = "nemo"

    def __init__(self, model_path: str, device: str = "auto") -> None:
        self.model_version = Path(model_path).name
        self._path = model_path
        self._device = device
        self._model: Any = None
        self.error: str | None = None
        self._lock = threading.Lock()
        threading.Thread(target=self._load, daemon=True).start()

    def _load(self) -> None:
        try:
            import nemo.collections.asr as nemo_asr  # only in the NeMo container

            model = nemo_asr.models.ASRModel.restore_from(self._path, map_location="cpu")
            device = "cuda" if self._device == "auto" and _cuda_available() else "cpu"
            self._model = model.to(device).eval()
            log.info("NeMo model ready on %s", device)
        except Exception as e:
            self.error = f"{type(e).__name__}: {e}"[:500]
            log.exception("NeMo model failed to load")

    def is_ready(self) -> bool:
        return self._model is not None

    def _run(self, pcm: bytes) -> str:
        import numpy as np

        audio = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
        with self._lock:
            out = self._model.transcribe([audio], batch_size=1, verbose=False)
        first = out[0] if isinstance(out, list) else out
        text_ = getattr(first, "text", first)  # newer NeMo returns Hypothesis objects
        return str(text_).strip()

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
    if name == "nemo":
        if not model_id or model_id == default_model():
            raise RuntimeError("ASR_ENGINE=nemo needs ASR_MODEL_ID pointing at our .nemo file")
        return NemoEngine(model_id)
    raise NotImplementedError(f"unknown ASR engine '{name}'")
