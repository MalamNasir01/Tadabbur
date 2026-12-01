from fastapi.testclient import TestClient
from tadabbur_speech.engines import MockEngine
from tadabbur_speech.main import app


def test_health_and_ready_with_mock_engine() -> None:
    c = TestClient(app)
    assert c.get("/healthz").json() == {"status": "ok"}
    assert c.get("/readyz").json()["status"] == "ready"


async def test_mock_transcript_grows_with_audio() -> None:
    import math
    import struct

    def tone(sec: float) -> bytes:
        return b"".join(
            struct.pack("<h", int(4000 * math.sin(i / 3))) for i in range(int(16000 * sec))
        )

    e = MockEngine("قل هو الله احد", words_per_second=2)
    assert await e.transcribe(tone(1)) == "قل هو"  # 1 s of speech → 2 words
    assert await e.transcribe(tone(3)) == "قل هو الله احد"
    assert await MockEngine("قل هو").transcribe(b"\x00\x00" * 32000) == ""  # silence → nothing


async def test_nemo_engine_uses_the_same_interface(monkeypatch: object) -> None:
    """NeMo isn't installed here: inject a stand-in module and check the engine contract."""
    import asyncio
    import sys
    import types

    from tadabbur_speech.engines import NemoEngine, get_engine

    class FakeModel:
        def to(self, device: str) -> "FakeModel":
            return self

        def eval(self) -> "FakeModel":
            return self

        def transcribe(self, audio: list[object], batch_size: int, verbose: bool) -> list[str]:
            return ["قل هو الله احد"]

    asr = types.SimpleNamespace(
        models=types.SimpleNamespace(
            ASRModel=types.SimpleNamespace(restore_from=lambda p, map_location: FakeModel())
        )
    )
    nemo = types.ModuleType("nemo")
    collections = types.ModuleType("nemo.collections")
    asr_mod = types.ModuleType("nemo.collections.asr")
    asr_mod.models = asr.models  # type: ignore[attr-defined]
    sys.modules.update(
        {"nemo": nemo, "nemo.collections": collections, "nemo.collections.asr": asr_mod}
    )
    try:
        e = NemoEngine("/models/quran-fastconformer.nemo")
        for _ in range(50):
            if e.is_ready() or e.error:
                break
            await asyncio.sleep(0.05)
        assert e.is_ready(), e.error
        assert await e.transcribe(b"\x00\x00" * 16000) == "قل هو الله احد"
    finally:
        for k in ("nemo", "nemo.collections", "nemo.collections.asr"):
            sys.modules.pop(k, None)
    import pytest

    with pytest.raises(RuntimeError):
        get_engine("nemo")  # refuses to start without our own model file
