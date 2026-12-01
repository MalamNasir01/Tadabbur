from fastapi.testclient import TestClient
from tadabbur_speech.engines import MockEngine
from tadabbur_speech.main import app


def test_health_and_ready_with_mock_engine() -> None:
    c = TestClient(app)
    assert c.get("/healthz").json() == {"status": "ok"}
    assert c.get("/readyz").json()["status"] == "ready"


async def test_mock_transcript_grows_with_audio() -> None:
    e = MockEngine("قل هو الله احد", words_per_second=2)
    assert await e.transcribe(b"\x00\x00" * 16000) == "قل هو"  # 1 s → 2 words
    assert await e.transcribe(b"\x00\x00" * 16000 * 3) == "قل هو الله احد"
