"""API session → speech store claim/save → API report, against local Supabase."""

import asyncio
import os
import socket
import time
import uuid
from collections.abc import Iterator
from uuid import UUID

import asyncpg
import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import create_async_engine
from tadabbur_api.main import app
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
U1 = uuid.UUID("00000000-0000-0000-0000-0000000000f1")
U2 = uuid.UUID("00000000-0000-0000-0000-0000000000f2")


def auth(uid: uuid.UUID) -> dict[str, str]:
    t = jwt.encode(
        {"sub": str(uid), "aud": "authenticated", "exp": int(time.time()) + 300},
        SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {t}"}


def sql(q: str, *args: object) -> None:
    async def go() -> None:
        c = await asyncpg.connect(DSN)
        try:
            await c.execute(q, *args)
        finally:
            await c.close()

    asyncio.run(go())


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    for uid in (U1, U2):
        sql(
            "insert into auth.users (id, email) values ($1, $2) on conflict do nothing",
            uid,
            f"{uid}@t.local",
        )
    app.dependency_overrides[get_settings] = lambda: Settings(supabase_jwt_secret=SECRET)
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    sql("delete from auth.users where id = any($1::uuid[])", [U1, U2])


def test_plan_session_claim_save_and_report(client: TestClient) -> None:
    from tadabbur_speech.store import PgStore

    plan = client.post(
        "/v1/hifz/plans", headers=auth(U1), json={"ayah_start": "112:1", "ayah_end": "112:4"}
    )
    assert plan.status_code == 200
    r = client.post(
        "/v1/hifz/sessions",
        headers=auth(U1),
        json={"ayah_start": "112:1", "ayah_end": "112:4", "plan_id": plan.json()["id"]},
    )
    assert r.status_code == 200
    body = r.json()
    claims = jwt.decode(
        body["token"], Settings().speech_token_secret, algorithms=["HS256"], audience="speech"
    )
    assert claims["sid"] == body["session_id"] and claims["exp"] - time.time() <= 300

    async def speech_side() -> tuple[object, object, int]:
        store = PgStore(
            create_async_engine("postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres")
        )
        sid = UUID(body["session_id"])
        first = await store.claim(sid, claims["jti"])
        second = await store.claim(sid, claims["jti"])  # single use
        words = await store.expected_words(first["ayah_start_id"], first["ayah_end_id"])  # type: ignore[index]
        w = words[2]
        await store.save(
            sid,
            {
                "accuracy": 93.3,
                "words_total": 15,
                "words_correct": 14,
                "mistakes": [
                    {
                        "word_id": w.word_id,
                        "type": "wrong",
                        "heard": "الصمد",
                        "expected": w.text_uthmani,
                        "confidence": 0.4,
                    }
                ],
            },
            "test-model",
        )
        return first, second, len(words)

    first, second, n_words = asyncio.run(speech_side())
    assert first is not None and second is None and n_words == 15

    rep = client.get(f"/v1/hifz/sessions/{body['session_id']}", headers=auth(U1)).json()
    assert rep["accuracy"] == 93.3 and rep["mistakes"][0]["verse_key"] == "112:1"
    assert rep["by_type"] == {"wrong": 1} and rep["weakest_ayah"] == "112:1"
    plans = client.get("/v1/hifz/plans", headers=auth(U1)).json()
    assert plans[0]["sessions"] == 1 and plans[0]["best_accuracy"] == 93.3
    assert client.get("/v1/hifz/mistakes", headers=auth(U1)).json()[0]["count"] == 1


def test_reports_are_private(client: TestClient) -> None:
    r = client.post(
        "/v1/hifz/sessions", headers=auth(U1), json={"ayah_start": "1:1", "ayah_end": "1:7"}
    )
    assert (
        client.get(f"/v1/hifz/sessions/{r.json()['session_id']}", headers=auth(U2)).status_code
        == 404
    )


def test_session_validation(client: TestClient) -> None:
    assert (
        client.post("/v1/hifz/sessions", json={"ayah_start": "1:1", "ayah_end": "1:7"}).status_code
        == 401
    )
    bad = client.post(
        "/v1/hifz/sessions", headers=auth(U1), json={"ayah_start": "1:7", "ayah_end": "1:1"}
    )
    assert bad.status_code == 422


def test_same_range_reuses_the_plan_and_remove_deletes_copies(client: TestClient) -> None:
    body = {"ayah_start": "113:1", "ayah_end": "113:5"}
    a = client.post("/v1/hifz/plans", headers=auth(U2), json=body).json()
    b = client.post("/v1/hifz/plans", headers=auth(U2), json=body).json()
    assert a["id"] == b["id"]
    # A copy left over from before de-duplication is folded into one row.
    sql(
        """insert into public.hifz_plans (user_id, ayah_start_id, ayah_end_id)
           select user_id, ayah_start_id, ayah_end_id from public.hifz_plans where id = $1""",
        UUID(a["id"]),
    )
    rows = [
        p
        for p in client.get("/v1/hifz/plans", headers=auth(U2)).json()
        if p["ayah_start"] == "113:1"
    ]
    assert len(rows) == 1 and rows[0]["id"] == a["id"]
    # Someone else can't remove it; the owner removes it and its copy.
    assert client.delete(f"/v1/hifz/plans/{a['id']}", headers=auth(U1)).status_code == 404
    assert client.delete(f"/v1/hifz/plans/{a['id']}", headers=auth(U2)).status_code == 204
    left = [
        p
        for p in client.get("/v1/hifz/plans", headers=auth(U2)).json()
        if p["ayah_start"] == "113:1"
    ]
    assert left == []


def test_open_plans_are_limited(client: TestClient) -> None:
    from tadabbur_api.hifz import MAX_PLANS

    sql("delete from public.hifz_plans where user_id = $1", U2)
    keys = (
        [f"114:{n}" for n in range(1, 7)]
        + [f"112:{n}" for n in range(1, 5)]
        + ["1:1", "1:2", "1:3"]
    )
    codes = [
        client.post(
            "/v1/hifz/plans", headers=auth(U2), json={"ayah_start": k, "ayah_end": k}
        ).status_code
        for k in keys[: MAX_PLANS + 1]
    ]
    assert codes[:MAX_PLANS] == [200] * MAX_PLANS and codes[MAX_PLANS] == 409
    sql("delete from public.hifz_plans where user_id = $1", U2)
