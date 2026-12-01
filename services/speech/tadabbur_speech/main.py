"""Speech service: WebSocket recitation feedback (§11.1).

wss://speech…/v1/recite?session_id=…&token=…
  client → binary 16 kHz mono PCM16 (~250 ms frames); JSON {type: start|stop|ping}
  server → {type: word|position|summary|error|pong|ready}
"""

import json
import logging
from typing import Any
from uuid import UUID

import jwt
from fastapi import FastAPI, Response, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import create_async_engine

from .engines import MockEngine, get_engine
from .session import Session
from .settings import get_settings
from .store import PgStore, Store

log = logging.getLogger("tadabbur.speech")
settings = get_settings()
settings.assert_safe()
engine = get_engine(settings.asr_engine, settings.asr_model_id or None)
app = FastAPI(title="Tadabbur Speech", version="0.1.0")
app.state.store = PgStore(
    create_async_engine(settings.database_url, pool_pre_ping=True, pool_size=5)
)

MAX_FRAME = 64_000  # bytes (~2 s); larger frames are refused
MAX_SESSION_BYTES = 32_000 * 60 * 15  # 15 minutes of audio per session


@app.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/readyz")
async def readyz(response: Response) -> dict[str, str]:
    if not engine.is_ready():
        response.status_code = 503
        err = getattr(engine, "error", None)
        return {"status": "failed", "error": err} if err else {"status": "loading"}
    return {"status": "ready", "engine": engine.name, "model": engine.model_version}


def verify(token: str, session_id: str) -> dict[str, Any] | None:
    try:
        claims: dict[str, Any] = jwt.decode(
            token,
            settings.speech_token_secret,
            algorithms=["HS256"],
            audience="speech",
            options={"require": ["exp", "jti", "sid"]},
        )
    except jwt.PyJWTError:
        return None
    return claims if claims.get("sid") == session_id else None


async def _error(ws: WebSocket, code: str, message: str, close: int = 4400) -> None:
    await ws.send_json({"type": "error", "code": code, "message": message})
    await ws.close(code=close)


@app.websocket("/v1/recite")
async def recite(ws: WebSocket, session_id: str, token: str) -> None:
    await ws.accept()
    store: Store = app.state.store
    claims = verify(token, session_id)
    if claims is None:
        return await _error(ws, "unauthorized", "invalid or expired token", 4401)
    if not engine.is_ready():
        return await _error(ws, "not_ready", "Getting ready… try again in a moment", 4503)
    sid = UUID(session_id)
    info = await store.claim(sid, str(claims["jti"]))
    if info is None:
        return await _error(
            ws, "token_used", "this session token was already used or expired", 4401
        )

    expected = await store.expected_words(info["ayah_start_id"], info["ayah_end_id"])
    # Mock mode: the mock "hears" the expected text, so Recite can be demoed with no model.
    eng = MockEngine(" ".join(w.normalised for w in expected)) if engine.name == "mock" else engine
    session = Session(
        engine=eng, expected=expected, mode=info["mode"], tashkeel=settings.tashkeel_checks
    )
    await ws.send_json({"type": "ready", "words": len(expected), "engine": engine.name})
    received = 0
    try:
        while True:
            msg = await ws.receive()
            if msg.get("type") == "websocket.disconnect":
                break
            if (data := msg.get("bytes")) is not None:
                if len(data) > MAX_FRAME or received + len(data) > MAX_SESSION_BYTES:
                    return await _error(ws, "too_large", "audio frame or session too long")
                received += len(data)
                for ev in await session.feed(data):
                    await ws.send_json(ev)
                continue
            ctrl = json.loads(msg.get("text") or "{}")
            if ctrl.get("type") == "ping":
                await ws.send_json({"type": "pong"})
            elif ctrl.get("type") == "stop":
                for ev in await session.finish():
                    await ws.send_json(ev)
                await store.save(sid, session.summary(), engine.model_version)
                await ws.close()
                return
    except WebSocketDisconnect:
        pass
    # Connection dropped: keep what was decided so far (the app can resume with a new session).
    if session.decided:
        await store.save(sid, session.summary(), engine.model_version)
