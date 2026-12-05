import pytest
from fastapi.testclient import TestClient
from tadabbur_speech import main


class FakeStore:
    async def quran_words(self) -> list[tuple[str, list[str]]]:
        return [
            ("111:5", ["في", "جيدها", "حبل", "من", "مسد"]),
            ("112:1", ["قل", "هو", "الله", "احد"]),
            ("112:2", ["الله", "الصمد"]),
            ("112:3", ["لم", "يلد", "ولم", "يولد"]),
        ]


def test_identify_is_internal_and_finds_the_recited_ayah(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main.settings, "internal_token", "s3cret")
    monkeypatch.setattr(main.app.state, "store", FakeStore())
    monkeypatch.setattr(main, "_finder", None)
    c = TestClient(main.app)
    assert c.post("/v1/identify", content=b"x").status_code == 401
    assert c.post("/v1/identify", headers={"X-Internal-Token": "s3cret"}).status_code == 413
    r = c.post("/v1/identify", content=b"audio", headers={"X-Internal-Token": "s3cret"}).json()
    # Mock mode "hears" Surat al-Ikhlas 1-2.
    assert r["status"] == "done"
    assert r["matches"][0]["start"] == "112:1" and r["matches"][0]["end"] == "112:2"
