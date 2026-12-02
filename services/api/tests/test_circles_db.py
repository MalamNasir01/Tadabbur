"""Circles, Teacher Mode (consent-gated reports), revision queue: against local Supabase."""

import asyncio
import os
import socket
import time
import uuid
from collections.abc import Iterator

import asyncpg
import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import create_async_engine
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
TEACHER, STUDENT, OUTSIDER = (
    uuid.UUID(f"00000000-0000-0000-0000-0000000000d{i}") for i in (1, 2, 3)
)


def auth(uid: uuid.UUID) -> dict[str, str]:
    t = jwt.encode(
        {"sub": str(uid), "aud": "authenticated", "exp": int(time.time()) + 300},
        SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {t}"}


def sql(q: str, *args: object) -> object:
    async def go() -> object:
        c = await asyncpg.connect(DSN)
        try:
            return await c.fetchval(q, *args)
        finally:
            await c.close()

    return asyncio.run(go())


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    for uid in (TEACHER, STUDENT, OUTSIDER):
        sql(
            "insert into auth.users (id, email) values ($1, $2) on conflict do nothing",
            uid,
            f"{uid}@t.local",
        )
    app.dependency_overrides[get_settings] = lambda: Settings(supabase_jwt_secret=SECRET)
    limiter.reset()
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    sql("delete from auth.users where id = any($1::uuid[])", [TEACHER, STUDENT, OUTSIDER])


def test_circle_teacher_flow_and_consent(client: TestClient) -> None:
    c = client.post("/v1/circles", headers=auth(TEACHER), json={"name": "Juz 'Amma class"}).json()
    assert c["role"] == "teacher" and len(c["invite_code"]) == 8
    assert (
        client.post(
            "/v1/circles/join", headers=auth(STUDENT), json={"invite_code": "NOPE1234"}
        ).status_code
        == 404
    )
    joined = client.post(
        "/v1/circles/join", headers=auth(STUDENT), json={"invite_code": c["invite_code"].lower()}
    ).json()
    assert joined["role"] == "member" and joined["members"] == 2

    # Only members see the feed; only the teacher sets assignments.
    assert client.get(f"/v1/circles/{c['id']}/feed", headers=auth(OUTSIDER)).status_code == 404
    assert (
        client.post(
            f"/v1/circles/{c['id']}/assignments",
            headers=auth(STUDENT),
            json={"title": "x", "ayah_start": "112:1", "ayah_end": "112:4"},
        ).status_code
        == 403
    )
    a = client.post(
        f"/v1/circles/{c['id']}/assignments",
        headers=auth(TEACHER),
        json={"title": "Memorise Al-Ikhlas", "ayah_start": "112:1", "ayah_end": "112:4"},
    ).json()
    feed = client.get(f"/v1/circles/{c['id']}/feed", headers=auth(STUDENT)).json()
    assert feed["assignments"][0]["title"] == "Memorise Al-Ikhlas" and feed["daily_ayah"]

    # Student finishes a recitation session and submits it.
    s = client.post(
        "/v1/hifz/sessions",
        headers=auth(STUDENT),
        json={"ayah_start": "112:1", "ayah_end": "112:4"},
    ).json()

    async def finish() -> None:
        from tadabbur_speech.store import PgStore

        store = PgStore(
            create_async_engine("postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres")
        )
        await store.save(
            uuid.UUID(s["session_id"]),
            {
                "accuracy": 80.0,
                "words_total": 15,
                "words_correct": 12,
                "mistakes": [],
                "per_ayah": {
                    "112:1": {"total": 4, "correct": 4},
                    "112:2": {"total": 2, "correct": 0},
                },
            },
            "test",
        )

    asyncio.run(finish())
    assert client.post(
        f"/v1/assignments/{a['id']}/submit",
        headers=auth(STUDENT),
        json={"session_id": s["session_id"]},
    ).json() == {"status": "submitted"}

    # Report needs the student's consent.
    url = f"/v1/teacher/students/{STUDENT}/report?circle_id={c['id']}"
    assert client.get(url, headers=auth(TEACHER)).status_code == 403
    sql("insert into consents (user_id, type) values ($1, 'teacher_share')", STUDENT)
    rep = client.get(url, headers=auth(TEACHER)).json()
    assert (
        rep["sessions"][0]["accuracy"] == 80.0
        and rep["submissions"][0]["title"] == "Memorise Al-Ikhlas"
    )
    assert client.get(url, headers=auth(OUTSIDER)).status_code == 403
    sql("update consents set revoked_at = now() where user_id = $1", STUDENT)
    assert client.get(url, headers=auth(TEACHER)).status_code == 403  # revocable at any time


def test_review_queue_puts_weak_ayahs_first(client: TestClient) -> None:
    q = client.get("/v1/hifz/review-queue", headers=auth(STUDENT)).json()
    keys = [i["verse_key"] for i in q["items"]]
    assert keys[0] == "112:2" and "112:1" in keys  # the weak ayah is due first


def test_kid_mode_blocks_circles(client: TestClient) -> None:
    sql("update profiles set kid_mode = true where id = $1", OUTSIDER)
    assert client.post("/v1/circles", headers=auth(OUTSIDER), json={"name": "x"}).status_code == 403


def test_transcribe_only_own_notes(client: TestClient) -> None:
    assert (
        client.post(
            "/v1/notes/transcribe", headers=auth(STUDENT), json={"path": f"{TEACHER}/n.m4a"}
        ).status_code
        == 403
    )
    r = client.post(
        "/v1/notes/transcribe", headers=auth(STUDENT), json={"path": f"{STUDENT}/n.m4a"}
    ).json()
    assert r["status"] == "pending_provider"


def test_transcribe_sends_own_note_to_speech(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    from tadabbur_api import circles

    seen: dict[str, object] = {}

    async def fake_fetch(_s: Settings, path: str) -> bytes:
        seen["path"] = path
        return b"audio-bytes"

    async def fake_speech(_s: Settings, audio: bytes, language: str | None) -> object:
        seen["audio"], seen["language"] = audio, language
        return circles.TranscribeOut(transcript="Alhamdulillah, na gode", status="done")

    monkeypatch.setattr(circles, "fetch_note_audio", fake_fetch)
    monkeypatch.setattr(circles, "speech_transcribe", fake_speech)
    r = client.post(
        "/v1/notes/transcribe",
        headers=auth(STUDENT),
        json={"path": f"{STUDENT}/1.m4a", "language": "ha"},
    )
    assert r.json() == {"transcript": "Alhamdulillah, na gode", "status": "done"}
    assert seen == {"path": f"{STUDENT}/1.m4a", "audio": b"audio-bytes", "language": "ha"}
    bad = client.post(
        "/v1/notes/transcribe",
        headers=auth(STUDENT),
        json={"path": f"{STUDENT}/../x.m4a", "language": "fr"},
    )
    assert bad.status_code == 422
