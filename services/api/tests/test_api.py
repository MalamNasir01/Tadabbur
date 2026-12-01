import pytest
from fastapi.testclient import TestClient
from tadabbur_api.main import app
from tadabbur_api.settings import Settings

client = TestClient(app)


def test_healthz() -> None:
    assert client.get("/healthz").json() == {"status": "ok"}


def test_meta_flags_sample_content_in_mock_mode() -> None:
    body = client.get("/v1/meta").json()
    assert body["mock_mode"] is True
    assert body["sample_label"] == "SAMPLE — NOT SCHOLAR-REVIEWED"


def test_prod_refuses_mock_mode() -> None:
    with pytest.raises(RuntimeError):
        Settings(app_env="prod", mock_mode=True).assert_safe()


def test_bad_verse_key_is_rejected() -> None:
    assert client.get("/v1/ayahs/abc").status_code == 400
    assert client.get("/v1/packs/everything").status_code == 400
