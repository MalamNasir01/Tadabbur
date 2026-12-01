"""RevenueCat webhook → entitlements (against local Supabase)."""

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
HOOK = "test-revenuecat-hook-secret"
U = uuid.UUID("00000000-0000-0000-0000-0000000000e9")


def sql(q: str, *a: object) -> None:
    async def go() -> None:
        c = await asyncpg.connect("postgresql://postgres:postgres@127.0.0.1:54322/postgres")
        try:
            await c.execute(q, *a)
        finally:
            await c.close()

    asyncio.run(go())


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    sql("insert into auth.users (id, email) values ($1, 'b@t.local') on conflict do nothing", U)
    app.dependency_overrides[get_settings] = lambda: Settings(
        supabase_jwt_secret=SECRET, revenuecat_webhook_secret=HOOK
    )
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    sql("delete from auth.users where id = $1", U)


def event(kind: str, eid: str, exp_ms: int | None) -> dict[str, object]:
    return {
        "event": {
            "type": kind,
            "id": eid,
            "app_user_id": str(U),
            "entitlement_ids": ["premium"],
            "product_id": "premium_monthly",
            "store": "PLAY_STORE",
            "expiration_at_ms": exp_ms,
        }
    }


def test_webhook_requires_the_secret(client: TestClient) -> None:
    assert (
        client.post(
            "/v1/billing/revenuecat", json=event("INITIAL_PURCHASE", "e1", None)
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/v1/billing/revenuecat", json={}, headers={"Authorization": "Bearer nope"}
        ).status_code
        == 401
    )


def test_purchase_then_expiry(client: TestClient) -> None:
    h = {"Authorization": f"Bearer {HOOK}"}
    future = int((time.time() + 30 * 86400) * 1000)
    assert client.post(
        "/v1/billing/revenuecat", json=event("INITIAL_PURCHASE", "e1", future), headers=h
    ).json() == {"status": "ok"}
    tok = jwt.encode(
        {"sub": str(U), "aud": "authenticated", "exp": int(time.time()) + 300},
        SECRET,
        algorithm="HS256",
    )
    me = client.get("/v1/me/entitlements", headers={"Authorization": f"Bearer {tok}"}).json()
    assert me[0]["entitlement"] == "premium" and me[0]["active"] is True
    client.post("/v1/billing/revenuecat", json=event("EXPIRATION", "e2", None), headers=h)
    me = client.get("/v1/me/entitlements", headers={"Authorization": f"Bearer {tok}"}).json()
    assert me[0]["active"] is False
