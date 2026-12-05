"""The Quran assistant routes against local Supabase, with the reflection and speech services
replaced by stand-ins. Skipped without a database unless REQUIRE_DB=1 (CI)."""

import asyncio
import json
import os
import socket
import time
import uuid
from collections.abc import Callable, Iterator
from typing import Any

import asyncpg  # type: ignore[import-untyped]
import httpx
import jwt
import pytest
from fastapi.testclient import TestClient
from tadabbur_api import assistant
from tadabbur_api import user as user_module
from tadabbur_api.main import app
from tadabbur_api.ratelimit import limiter
from tadabbur_api.settings import Settings, get_settings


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

SECRET = "test-secret-for-hs256-tokens-at-least-32-chars"
DSN = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
ADULT = uuid.UUID("00000000-0000-0000-0000-0000000000f1")
CHILD = uuid.UUID("00000000-0000-0000-0000-0000000000f2")
seen: dict[str, Any] = {}


def sql(query: str, *args: Any) -> Any:
    async def go() -> Any:
        conn = await asyncpg.connect(DSN)
        try:
            return await conn.fetchval(query, *args)
        finally:
            await conn.close()

    return asyncio.run(go())


def token(uid: uuid.UUID) -> dict[str, str]:
    t = jwt.encode(
        {"sub": str(uid), "aud": "authenticated", "exp": int(time.time()) + 300},
        SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {t}"}


def mock(handler: Callable[[httpx.Request], httpx.Response], base: str) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url=base)


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    for uid in (ADULT, CHILD):
        sql(
            "insert into auth.users (id, email) values ($1, $2) on conflict do nothing",
            uid,
            f"{uid}@test.local",
        )
    sql("update profiles set kid_mode = true where id = $1", CHILD)

    async def reflection() -> httpx.AsyncClient:
        def handler(req: httpx.Request) -> httpx.Response:
            seen["reflection"] = json.loads(req.content)
            return httpx.Response(
                200,
                json={
                    "refused": False,
                    "answer": "Say: He is Allah, One (112:1).",
                    "refused_reason": None,
                    "passages": [{"id": 1, "source_name": "Tafsir", "ref": "Tafsir 112:1"}],
                    "is_sample": False,
                    "ayahs": ["112:1", "999:1"],
                },
            )

        return mock(handler, "http://reflection")

    async def speech() -> httpx.AsyncClient:
        def handler(req: httpx.Request) -> httpx.Response:
            seen["speech"] = (req.url.path, len(req.content))
            if req.url.path == "/v1/identify":
                return httpx.Response(
                    200,
                    json={
                        "status": "done",
                        "heard": "قل هو الله احد",
                        "matches": [{"start": "112:1", "end": "112:2", "word": 0, "score": 0.97}],
                    },
                )
            return httpx.Response(200, json={"transcript": "What is patience?", "status": "done"})

        return mock(handler, "http://speech")

    app.dependency_overrides[get_settings] = lambda: Settings(
        supabase_jwt_secret=SECRET, mock_mode=True, internal_token="t"
    )
    app.dependency_overrides[user_module.reflection_client] = reflection
    app.dependency_overrides[assistant.speech_client] = speech
    limiter.reset()
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    limiter.reset()
    sql("delete from auth.users where id = any($1::uuid[])", [ADULT, CHILD])


def test_question_gets_an_answer_with_ayahs_to_open(client: TestClient) -> None:
    r = client.post(
        "/v1/assistant/ask",
        headers=token(ADULT),
        json={"question": "Who is Allah? write to me@x.com", "lang": "ha"},
    )
    assert r.status_code == 200
    body = r.json()
    assert not body["refused"] and body["sources"][0]["display_ref"] == "Tafsir 112:1"
    [ayah] = body["ayahs"]  # the unknown 999:1 is dropped
    assert ayah["verse_key"] == "112:1" and ayah["surah_name"] and ayah["text_uthmani"]
    assert seen["reflection"]["language"] == "en"  # answers stay English (DECISIONS #77)
    logged = sql("select question_redacted from ask_logs where ayah_id is null order by id desc")
    assert "[email]" in logged and "me@x.com" not in logged


def test_kid_mode_has_no_free_questions_but_can_find_ayahs(client: TestClient) -> None:
    kid = token(CHILD)
    assert (
        client.post("/v1/assistant/ask", headers=kid, json={"question": "Who?"}).status_code == 403
    )
    assert client.post("/v1/assistant/transcribe", headers=kid, content=b"aac").status_code == 403
    assert client.post("/v1/search/voice", headers=kid, content=b"aac").status_code == 200


def test_spoken_question_becomes_text(client: TestClient) -> None:
    r = client.post("/v1/assistant/transcribe?language=ha", headers=token(ADULT), content=b"aac")
    assert r.json() == {"text": "What is patience?", "status": "done"}
    assert seen["speech"] == ("/v1/notes/transcribe", 3)


def test_recitation_finds_the_ayah(client: TestClient) -> None:
    r = client.post("/v1/search/voice?lang=en", headers=token(ADULT), content=b"aac-audio")
    body = r.json()
    assert body["status"] == "done"
    [m] = body["matches"]
    assert (m["verse_key"], m["end"], m["surah_name"]) == ("112:1", "112:2", "Al-Ikhlas")
    assert m["translation"]


def test_audio_is_required_and_bounded(client: TestClient) -> None:
    h = token(ADULT)
    assert client.post("/v1/search/voice", headers=h, content=b"").status_code == 400
    big = b"x" * (assistant.MAX_AUDIO_BYTES + 1)
    assert client.post("/v1/search/voice", headers=h, content=big).status_code == 413
    assert client.post("/v1/search/voice", content=b"aac").status_code == 401
