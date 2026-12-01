"""Review workflow, auth, Q&A proxy and commit against local Supabase. Tokens are HS256-signed
with a test secret (the API also accepts Supabase's JWKS-signed tokens in real use)."""

import asyncio
import os
import socket
import time
import uuid
from collections.abc import Iterator

import asyncpg
import httpx
import jwt
import pytest
from fastapi.testclient import TestClient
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


def sql(fn):  # type: ignore[no-untyped-def]
    """Run an async function with a raw asyncpg connection (test setup only)."""

    async def go():  # type: ignore[no-untyped-def]
        conn = await asyncpg.connect(DSN)
        try:
            async with conn.transaction():
                return await fn(conn)
        finally:
            await conn.close()

    return asyncio.run(go())


REVIEWER = uuid.UUID("00000000-0000-0000-0000-0000000000e1")
READER = uuid.UUID("00000000-0000-0000-0000-0000000000e2")


def token(uid: uuid.UUID) -> dict[str, str]:
    t = jwt.encode(
        {
            "sub": str(uid),
            "aud": "authenticated",
            "exp": int(time.time()) + 300,
            "role": "authenticated",
        },
        SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {t}"}


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    async def setup(c: asyncpg.Connection) -> None:
        for uid in (REVIEWER, READER):
            await c.execute(
                "insert into auth.users (id, email) values ($1, $2) on conflict do nothing",
                uid,
                f"{uid}@test.local",
            )
        await c.execute(
            "insert into user_roles values ($1, 'reviewer'), ($1, 'editor') on conflict do nothing",
            REVIEWER,
        )
        # A fresh draft to review: one auto_checked card version for 113:1.
        aid = await c.fetchval("select id from ayahs where verse_key = '113:1'")
        pid = await c.fetchval("select id from passages where ayah_start_id = $1 limit 1", aid)
        await c.execute("delete from reflections where ayah_id = $1", aid)
        for layer, sentence in (
            ("meaning", "Seek refuge in the Lord of daybreak."),
            ("action", "Say this ayah before sleep."),
        ):
            rid = await c.fetchval(
                """insert into reflections (ayah_id, language, layer, body_json, status, version,
                                            model_id, is_sample)
                   values ($1, 'en', $2, $3::jsonb, 'auto_checked', 1, 'test', true) returning id""",
                aid,
                layer,
                '{"sentences": ["' + sentence + '"]}',
            )
            await c.execute(
                """insert into citations (reflection_id, passage_id, sentence_index, display_ref)
                   values ($1, $2, 0, 'test')""",
                rid,
                pid,
            )

    sql(setup)

    def settings() -> Settings:
        return Settings(supabase_jwt_secret=SECRET, mock_mode=True)

    async def fake_reflection() -> httpx.AsyncClient:
        def handler(req: httpx.Request) -> httpx.Response:
            return httpx.Response(
                200,
                json={
                    "refused": False,
                    "answer": "SAMPLE answer.",
                    "refused_reason": None,
                    "passages": [{"id": 1, "source_name": "SAMPLE", "ref": "1:5"}],
                    "is_sample": True,
                },
            )

        return httpx.AsyncClient(
            transport=httpx.MockTransport(handler), base_url="http://reflection"
        )

    app.dependency_overrides[get_settings] = settings
    app.dependency_overrides[user_module.reflection_client] = fake_reflection
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()

    async def teardown(c: asyncpg.Connection) -> None:
        aid = await c.fetchval("select id from ayahs where verse_key = '113:1'")
        await c.execute("delete from actions where ayah_id = $1", aid)
        await c.execute("delete from reflections where ayah_id = $1", aid)
        await c.execute("delete from auth.users where id = any($1::uuid[])", [REVIEWER, READER])

    sql(teardown)


def test_admin_requires_sign_in_and_role(client: TestClient) -> None:
    assert client.get("/v1/admin/review-queue").status_code == 401
    assert (
        client.get("/v1/admin/review-queue", headers={"Authorization": "Bearer junk"}).status_code
        == 401
    )
    assert client.get("/v1/admin/review-queue", headers=token(READER)).status_code == 403


def test_full_review_flow_publishes_card_and_action(client: TestClient) -> None:
    h = token(REVIEWER)
    queue = client.get("/v1/admin/review-queue", headers=h).json()
    assert any(q["verse_key"] == "113:1" for q in queue)
    detail = client.get("/v1/admin/drafts/113:1/1", headers=h).json()
    assert {lay["layer"] for lay in detail["layers"]} == {"meaning", "action"}
    assert detail["passages"] and detail["layers"][0]["sentences"][0]["passage_ids"]

    # Not visible to the app yet.
    assert client.get("/v1/ayahs/113:1/card").status_code == 404
    # Editing keeps the sentence count (each sentence keeps its citation).
    mid = next(lay["id"] for lay in detail["layers"] if lay["layer"] == "meaning")
    bad = client.post(
        f"/v1/admin/reflections/{mid}/edit", headers=h, json={"sentences": ["a", "b"]}
    )
    assert bad.status_code == 422
    ok = client.post(
        f"/v1/admin/reflections/{mid}/edit",
        headers=h,
        json={"sentences": ["Seek refuge with the Lord of the daybreak."]},
    )
    assert ok.json()["status"] == "in_review"
    # Publish before approval is refused.
    assert client.post(f"/v1/admin/reflections/{mid}/publish", headers=h).status_code == 409

    assert client.post("/v1/admin/cards/113:1/1/approve", headers=h, json={}).json()["layers"] == 2
    assert client.post("/v1/admin/cards/113:1/1/publish", headers=h, json={}).status_code == 200

    card = client.get("/v1/ayahs/113:1/card").json()
    assert card["meaning"]["sentences"][0]["text"] == "Seek refuge with the Lord of the daybreak."
    assert card["commit_action"]["text"] == "Say this ayah before sleep."

    history = client.get("/v1/admin/drafts/113:1/1", headers=h).json()["history"]
    assert [x["status"] for x in history if x["reflection_id"] == mid][-1] == "published"


def test_reject_needs_a_comment(client: TestClient) -> None:
    h = token(REVIEWER)
    rid = client.get("/v1/admin/drafts/113:1/1", headers=h).json()["layers"][0]["id"]
    assert client.post(f"/v1/admin/reflections/{rid}/reject", headers=h, json={}).status_code in (
        409,
        422,
    )


def test_commit_action_requires_sign_in_and_is_idempotent(client: TestClient) -> None:
    card = client.get("/v1/ayahs/1:5/card").json()
    aid = card["commit_action"]["id"]
    assert client.post(f"/v1/actions/{aid}/commit", json={}).status_code == 401
    a = client.post(
        f"/v1/actions/{aid}/commit",
        headers=token(READER),
        json={"reminder_at": "2026-12-02T06:00:00Z"},
    )
    b = client.post(f"/v1/actions/{aid}/commit", headers=token(READER), json={})
    assert a.status_code == 200 and a.json()["user_action_id"] == b.json()["user_action_id"]


def test_ask_is_logged_anonymously_and_rate_limited(client: TestClient) -> None:
    limiter.reset()
    h = token(READER)
    r = client.post(
        "/v1/ask",
        headers=h,
        json={"verse_key": "1:5", "question": "Email me at x@y.com about help"},
    )
    assert r.status_code == 200 and r.json()["sources"]

    async def last_log(c: asyncpg.Connection) -> str:
        return str(
            await c.fetchval("select question_redacted from ask_logs order by id desc limit 1")
        )

    q = sql(last_log)
    assert "[email]" in q and "x@y.com" not in q
    for _ in range(25):
        last = client.post(
            "/v1/ask", headers=h, json={"verse_key": "1:5", "question": "What is the meaning?"}
        )
    assert last.status_code == 429
    limiter.reset()
