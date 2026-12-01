"""ASR engine interface. Whisper Quran engine arrives in M3, NeMo in M6."""

from typing import Protocol


class ASREngine(Protocol):
    name: str

    def is_ready(self) -> bool: ...

    async def transcribe(self, pcm16_mono_16k: bytes) -> str: ...


class MockEngine:
    """Echoes a scripted transcript so the Recite flow can be demoed with no GPU."""

    name = "mock"

    def __init__(self, script: str = "") -> None:
        self._script = script

    def is_ready(self) -> bool:
        return True

    async def transcribe(self, pcm16_mono_16k: bytes) -> str:
        return self._script


def get_engine(name: str) -> ASREngine:
    if name == "mock":
        return MockEngine()
    raise NotImplementedError(f"ASR engine '{name}' is built in M3")
