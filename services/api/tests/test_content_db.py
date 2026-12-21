"""Integration tests against local Supabase with the launch-scope seed (`pnpm seed:fetch` +
`supabase db reset`). Skipped when no database is reachable, unless REQUIRE_DB=1 (CI)."""

import json
import os
import socket
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from tadabbur_api.main import app

FIXTURE = Path(__file__).resolve().parents[3] / ".cache" / "quran" / "launch_scope.json"


def _db_up() -> bool:
    try:
        socket.create_connection(("127.0.0.1", 54322), timeout=1).close()
        return True
    except OSError:
        return False


if not _db_up():
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but local Supabase is not running")
    pytest.skip("local Supabase not running", allow_module_level=True)


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    # One client (one event loop) for the module: asyncpg connections belong to a loop.
    with TestClient(app) as c:
        yield c


def test_surahs_list_all_114_and_are_cacheable(client: TestClient) -> None:
    r = client.get("/v1/surahs")
    assert r.status_code == 200
    body = r.json()
    assert len(body) == 114
    assert "max-age" in r.headers["cache-control"]
    assert next(s for s in body if s["number"] == 1)["available_ayahs"] == 7


def test_etag_returns_304(client: TestClient) -> None:
    first = client.get("/v1/surahs")
    again = client.get("/v1/surahs", headers={"If-None-Match": first.headers["etag"]})
    assert again.status_code == 304


def test_ayah_text_is_exact_and_credited(client: TestClient) -> None:
    body = client.get("/v1/ayahs/1:5?translations=en,ha&words=true").json()
    # Byte-for-byte identical to what the source served (no re-ordering, no normalisation).
    raw = json.loads(FIXTURE.read_text(encoding="utf-8")) if FIXTURE.exists() else None
    if raw is not None:
        src = next(a for a in raw["ayahs"] if a["verse_key"] == "1:5")
        assert body["text_uthmani"].encode() == src["text_uthmani"].encode()
    assert body["text_uthmani"].split() and "\u0640" not in body["text_uthmani"]
    assert {t["language"] for t in body["translations"]} == {"en", "ha"}
    assert all(t["source_name"] for t in body["translations"])
    assert [w["position"] for w in body["words"]] == [1, 2, 3, 4]


def test_card_serves_published_layers_only(client: TestClient) -> None:
    card = client.get("/v1/ayahs/1:5/card?lang=en").json()
    texts = [s["text"] for layer in ("meaning", "lessons") for s in card[layer]["sentences"]]
    assert all("UNPUBLISHED" not in t for t in texts)
    assert card["is_sample"] is True


def test_every_card_sentence_has_a_source(client: TestClient) -> None:
    card = client.get("/v1/ayahs/1:5/card?lang=en").json()
    for layer in ("meaning", "context", "lessons", "action", "teach"):
        for s in card[layer]["sentences"]:
            assert s["citations"], f"{layer}: {s['text']!r} has no citation"


def test_no_occasion_message_when_none_reported(client: TestClient) -> None:
    ctx = client.get("/v1/ayahs/1:5/card?lang=en").json()["context"]
    assert ctx["occasion"] is None
    assert (
        ctx["no_occasion_message"]
        == "No specific occasion of revelation is reported for this ayah."
    )


def test_card_missing_is_404(client: TestClient) -> None:
    assert client.get("/v1/ayahs/112:1/card").status_code == 404


def test_daily_ayah_is_stable(client: TestClient) -> None:
    a = client.get("/v1/daily-ayah").json()["verse_key"]
    assert client.get("/v1/daily-ayah").json()["verse_key"] == a


def test_search_arabic_and_translation(client: TestClient) -> None:
    ar = client.get("/v1/search", params={"q": "نستعين"}).json()
    assert any(h["verse_key"] == "1:5" for h in ar)
    en = client.get("/v1/search", params={"q": "ask for help"}).json()
    assert any(h["verse_key"] == "1:5" for h in en)


def test_pack_is_gzipped_versioned_and_published_only(client: TestClient) -> None:
    r = client.get("/v1/packs/surah-1", headers={"Accept-Encoding": "gzip"})
    assert r.status_code == 200
    assert r.headers.get("content-encoding") == "gzip"
    body = r.json()
    assert len(body["ayahs"]) == 7 and len(body["version"]) == 16
    assert "UNPUBLISHED" not in r.text


def test_mushaf_page_returns_every_ayah_on_it_with_words(client: TestClient) -> None:
    r = client.get("/v1/pages/604")
    assert r.status_code == 200 and "max-age" in r.headers["cache-control"]
    keys = [a["verse_key"] for a in r.json()]
    # Page 604 is al-Ikhlas, al-Falaq and an-Nas; the ayah before (111:5) may run onto it.
    assert {"112:1", "113:1", "114:6"} <= set(keys)
    assert all(a["words"] for a in r.json())
    assert client.get("/v1/pages/0").status_code == 422
    assert client.get("/v1/pages/605").status_code == 422
