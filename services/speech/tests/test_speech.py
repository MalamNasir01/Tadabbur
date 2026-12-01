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
