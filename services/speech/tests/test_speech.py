from fastapi.testclient import TestClient
from tadabbur_quran_text import tokenise
from tadabbur_speech.engines import MockEngine
from tadabbur_speech.main import app


def test_ready_with_mock_engine() -> None:
    assert TestClient(app).get("/readyz").json() == {"status": "ready", "engine": "mock"}


async def test_mock_engine_output_is_tokenisable() -> None:
    text = await MockEngine("قل هو الله احد").transcribe(b"")
    assert tokenise(text) == ["قل", "هو", "الله", "احد"]
