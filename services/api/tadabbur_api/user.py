"""Signed-in user endpoints that need server logic (§10). Simple CRUD on user-owned tables
(bookmarks, reports, check-ins) goes straight through supabase-js + RLS instead."""

import hashlib
import re
from datetime import datetime
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .auth import CurrentUser
from .db import session
from .ratelimit import limiter
from .settings import Settings, get_settings

router = APIRouter(prefix="/v1", tags=["user"])
DB = Annotated[AsyncSession, Depends(session)]
S = Annotated[Settings, Depends(get_settings)]


class CommitIn(BaseModel):
    reminder_at: datetime | None = None


class CommitOut(BaseModel):
    user_action_id: UUID
    text: str
    reminder_at: datetime | None


@router.post("/actions/{action_id}/commit")
async def commit_action(action_id: int, body: CommitIn, user: CurrentUser, db: DB) -> CommitOut:
    act = (
        await db.execute(
            text("select text from public.actions where id = :id and status = 'published'"),
            {"id": action_id},
        )
    ).first()
    if act is None:
        raise HTTPException(404, "action not found")
    existing = await db.scalar(
        text(
            "select id from public.user_actions where user_id = :u and action_id = :a and status = 'active'"
        ),
        {"u": user.id, "a": action_id},
    )
    if existing:
        await db.execute(
            text("update public.user_actions set reminder_at = :r where id = :id"),
            {"r": body.reminder_at, "id": existing},
        )
        uid = existing
    else:
        uid = await db.scalar(
            text("""insert into public.user_actions (user_id, action_id, reminder_at)
                    values (:u, :a, :r) returning id"""),
            {"u": user.id, "a": action_id, "r": body.reminder_at},
        )
    await db.commit()
    # The device schedules the local reminder; server push arrives in M4.
    return CommitOut(user_action_id=uid, text=act[0], reminder_at=body.reminder_at)


class AskIn(BaseModel):
    verse_key: str = Field(pattern=r"^\d{1,3}:\d{1,3}$")
    question: str = Field(min_length=3, max_length=500)


class AskSource(BaseModel):
    display_ref: str
    source_name: str


class AskOut(BaseModel):
    refused: bool
    answer: str
    sources: list[AskSource]
    is_sample: bool


_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
_DIGITS = re.compile(r"\+?\d[\d\s-]{5,}\d")


def redact(q: str) -> str:
    return _DIGITS.sub("[number]", _EMAIL.sub("[email]", q)).strip()[:500]


async def reflection_client(s: S) -> httpx.AsyncClient:  # overridden in tests
    return httpx.AsyncClient(base_url=s.reflection_url, timeout=60)


@router.post("/ask")
async def ask(
    body: AskIn,
    request: Request,
    user: CurrentUser,
    db: DB,
    s: S,
    client: Annotated[httpx.AsyncClient, Depends(reflection_client)],
) -> AskOut:
    limiter.check(f"ask:user:{user.id}", s.ask_per_user_per_hour)
    limiter.check(f"ask:ip:{request.client.host if request.client else '?'}", s.ask_per_ip_per_hour)
    kid = await db.scalar(
        text("select kid_mode from public.profiles where id = :u"), {"u": user.id}
    )
    if kid:
        raise HTTPException(403, "Ask is turned off in kid mode")
    async with client:
        r = await client.post(
            "/internal/ask",
            json={"verse_key": body.verse_key, "question": body.question},
            headers={"X-Internal-Token": s.internal_token},
        )
    if r.status_code != 200:
        raise HTTPException(503, "Ask is unavailable right now")
    out = r.json()
    ayah_id = await db.scalar(
        text("select id from public.ayahs where verse_key = :k"), {"k": body.verse_key}
    )
    # Anonymous log for editorial review: no user id, emails and numbers removed (§11.2).
    await db.execute(
        text("""insert into public.ask_logs (ayah_id, question_hash, question_redacted, answered, refused_reason)
                values (:a, :h, :q, :ans, :why)"""),
        {
            "a": ayah_id,
            "h": hashlib.sha256(body.question.strip().lower().encode()).hexdigest(),
            "q": redact(body.question),
            "ans": not out["refused"],
            "why": out.get("refused_reason"),
        },
    )
    await db.commit()
    return AskOut(
        refused=out["refused"],
        answer=out["answer"],
        sources=[
            AskSource(display_ref=p.get("ref") or p["source_name"], source_name=p["source_name"])
            for p in out["passages"]
        ],
        is_sample=out.get("is_sample", False),
    )
