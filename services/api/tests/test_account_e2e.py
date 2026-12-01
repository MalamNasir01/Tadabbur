"""Account deletion end to end against the FULL local Supabase stack (Auth + Storage):
real anonymous user, real ES256 token, real file. Skipped if the stack isn't running."""

import asyncio
import json
import os
import subprocess
from collections.abc import Iterator
from pathlib import Path

import asyncpg
import httpx
import pytest
from fastapi.testclient import TestClient
from tadabbur_api.main import app
from tadabbur_api.ratelimit import limiter
from tadabbur_api.settings import Settings, get_settings

ROOT = Path(__file__).resolve().parents[3]
DSN = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"


def _keys() -> dict[str, str] | None:
    try:
        httpx.get("http://127.0.0.1:54321/auth/v1/health", timeout=2).raise_for_status()
        out = subprocess.run(
            ["pnpm", "exec", "supabase", "status", "-o", "json"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=60,
        ).stdout
        return json.loads(out[out.index("{") :])
    except Exception:
        return None


KEYS = _keys()
if KEYS is None:
    if os.environ.get("REQUIRE_FULL_STACK") == "1":
        raise RuntimeError("REQUIRE_FULL_STACK=1 but local Supabase Auth is not running")
    pytest.skip("full local Supabase stack (auth/storage) not running", allow_module_level=True)


@pytest.fixture
def client() -> Iterator[TestClient]:
    assert KEYS
    app.dependency_overrides[get_settings] = lambda: Settings(
        supabase_service_role_key=KEYS["SERVICE_ROLE_KEY"]
    )
    limiter.reset()
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def fetch(q: str, *args: object) -> object:
    async def go() -> object:
        c = await asyncpg.connect(DSN)
        try:
            return await c.fetchval(q, *args)
        finally:
            await c.close()

    return asyncio.run(go())


def test_delete_account_removes_auth_user_rows_and_files(client: TestClient) -> None:
    assert KEYS
    anon = KEYS["ANON_KEY"]
    sign = httpx.post(
        "http://127.0.0.1:54321/auth/v1/signup", headers={"apikey": anon}, json={}, timeout=10
    ).json()
    token, uid = sign["access_token"], sign["user"]["id"]
    h = {"apikey": anon, "Authorization": f"Bearer {token}"}
    # A private voice note and some data.
    up = httpx.post(
        f"http://127.0.0.1:54321/storage/v1/object/notes-audio/{uid}/n1.m4a",
        headers=h,
        content=b"fake-audio",
        timeout=10,
    )
    assert up.status_code == 200, up.text
    r = httpx.post(
        "http://127.0.0.1:54321/rest/v1/teach_logs", headers=h, json={"user_id": uid}, timeout=10
    )
    assert r.status_code in (200, 201), r.text
    auth = {"Authorization": f"Bearer {token}"}

    export = client.get("/v1/me/export", headers=auth)
    assert export.status_code == 200 and len(export.json()["teach_logs"]) == 1
    assert "attachment" in export.headers["content-disposition"]

    assert client.delete("/v1/me", headers=auth).status_code == 204
    assert fetch("select count(*) from auth.users where id = $1::uuid", uid) == 0
    assert fetch("select count(*) from public.teach_logs where user_id = $1::uuid", uid) == 0
    assert fetch("select count(*) from public.profiles where id = $1::uuid", uid) == 0
    assert fetch("select count(*) from storage.objects where name like $1", f"{uid}/%") == 0
    # The old token no longer works anywhere in the API.
    assert client.get("/v1/me/export", headers=auth).status_code == 401
