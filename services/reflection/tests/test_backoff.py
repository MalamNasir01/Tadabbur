"""Rate limits (429) and gateway errors are retried, other errors are not."""

import httpx
from tadabbur_reflection.llm import post_with_backoff


async def test_retries_429_then_succeeds() -> None:
    calls = {"n": 0}

    def handler(_: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        return httpx.Response(429 if calls["n"] < 3 else 200, json={})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://x") as c:
        r = await post_with_backoff(c, "/y", base_s=0)
    assert r.status_code == 200 and calls["n"] == 3


async def test_does_not_retry_400() -> None:
    calls = {"n": 0}

    def handler(_: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        return httpx.Response(400, json={})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://x") as c:
        r = await post_with_backoff(c, "/y", base_s=0)
    assert r.status_code == 400 and calls["n"] == 1
