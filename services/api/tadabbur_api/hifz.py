"""Hifz Studio API (§10): plans, recitation sessions (short-lived single-use tokens for the speech
WebSocket, §5.1), session reports and recent mistakes."""

import secrets
import time
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal
from uuid import UUID

import jwt
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .auth import CurrentUser
from .db import session
from .ratelimit import limiter
from .settings import Settings, get_settings

router = APIRouter(prefix="/v1/hifz", tags=["hifz"])
DB = Annotated[AsyncSession, Depends(session)]
S = Annotated[Settings, Depends(get_settings)]
VerseKey = Annotated[str, Field(pattern=r"^\d{1,3}:\d{1,3}$")]
TOKEN_TTL = 300  # seconds (≤ 5 min, §5.1)


async def _ayah_id(db: AsyncSession, key: str) -> int:
    aid = await db.scalar(text("select id from public.ayahs where verse_key = :k"), {"k": key})
    if aid is None:
        raise HTTPException(404, f"ayah {key} is not available")
    return int(aid)


async def _range(db: AsyncSession, start: str, end: str) -> tuple[int, int]:
    a, b = await _ayah_id(db, start), await _ayah_id(db, end)
    if b < a:
        raise HTTPException(422, "the range ends before it starts")
    if b - a > 60:
        raise HTTPException(422, "choose at most 60 ayahs per session")
    return a, b


class PlanIn(BaseModel):
    ayah_start: VerseKey
    ayah_end: VerseKey
    pace_ayahs_per_day: int = Field(default=3, ge=1, le=50)


class PlanOut(BaseModel):
    id: UUID
    ayah_start: str
    ayah_end: str
    pace_ayahs_per_day: int
    status: str
    sessions: int
    best_accuracy: float | None


MAX_PLANS = 12  # open plans per person; finish or remove one to add another


@router.post("/plans")
async def create_plan(body: PlanIn, user: CurrentUser, db: DB) -> PlanOut:
    """Starting the same ayahs again reopens your existing plan instead of adding a copy."""
    a, b = await _range(db, body.ayah_start, body.ayah_end)
    existing = await db.scalar(
        text("""select id from public.hifz_plans
                where user_id = :u and ayah_start_id = :a and ayah_end_id = :b and status <> 'done'
                order by created_at limit 1"""),
        {"u": user.id, "a": a, "b": b},
    )
    if existing is not None:
        for p in await list_plans(user, db):
            if p.ayah_start == body.ayah_start and p.ayah_end == body.ayah_end:
                return p
    open_ranges = await db.scalar(
        text("""select count(distinct (ayah_start_id, ayah_end_id)) from public.hifz_plans
                where user_id = :u and status <> 'done'"""),
        {"u": user.id},
    )
    if (open_ranges or 0) >= MAX_PLANS:
        raise HTTPException(409, "too_many_plans")
    pid = await db.scalar(
        text("""insert into public.hifz_plans (user_id, ayah_start_id, ayah_end_id, pace_ayahs_per_day)
                values (:u, :a, :b, :p) returning id"""),
        {"u": user.id, "a": a, "b": b, "p": body.pace_ayahs_per_day},
    )
    await db.commit()
    return PlanOut(
        id=pid,
        ayah_start=body.ayah_start,
        ayah_end=body.ayah_end,
        pace_ayahs_per_day=body.pace_ayahs_per_day,
        status="active",
        sessions=0,
        best_accuracy=None,
    )


@router.get("/plans")
async def list_plans(user: CurrentUser, db: DB) -> list[PlanOut]:
    """One row per range. Copies made before plans were de-duplicated are folded together:
    their sessions count once, under the oldest plan (DECISIONS #72)."""
    rows = await db.execute(
        text("""select (array_agg(p.id order by p.created_at))[1], sa.verse_key, ea.verse_key,
                       min(p.pace_ayahs_per_day), min(p.status), count(r.id), max(r.accuracy),
                       max(coalesce(r.ended_at, p.created_at)) as touched
                from public.hifz_plans p
                join public.ayahs sa on sa.id = p.ayah_start_id join public.ayahs ea on ea.id = p.ayah_end_id
                left join public.recitation_sessions r on r.plan_id = p.id and r.ended_at is not null
                where p.user_id = :u and p.status <> 'done'
                group by p.ayah_start_id, p.ayah_end_id, sa.verse_key, ea.verse_key
                order by touched desc"""),
        {"u": user.id},
    )
    return [
        PlanOut(
            id=r[0],
            ayah_start=r[1],
            ayah_end=r[2],
            pace_ayahs_per_day=r[3],
            status=r[4],
            sessions=r[5],
            best_accuracy=float(r[6]) if r[6] is not None else None,
        )
        for r in rows.all()
    ]


@router.delete("/plans/{plan_id}", status_code=204)
async def remove_plan(plan_id: UUID, user: CurrentUser, db: DB) -> None:
    """Removes the plan and any copies of the same range. Past sessions and their reports stay
    (their plan link becomes empty)."""
    res = await db.execute(
        text("""delete from public.hifz_plans p using public.hifz_plans t
                where t.id = :id and t.user_id = :u and p.user_id = :u
                  and p.ayah_start_id = t.ayah_start_id and p.ayah_end_id = t.ayah_end_id"""),
        {"id": plan_id, "u": user.id},
    )
    await db.commit()
    if not res.rowcount:  # type: ignore[attr-defined]
        raise HTTPException(404, "plan not found")


class SessionIn(BaseModel):
    ayah_start: VerseKey
    ayah_end: VerseKey
    plan_id: UUID | None = None
    mode: Literal["hidden", "follow"] = "hidden"


class SessionOut(BaseModel):
    session_id: UUID
    token: str
    expires_at: datetime
    ws_url: str | None  # set in deployed environments; local apps derive it from the dev host


@router.post("/sessions")
async def create_session(body: SessionIn, user: CurrentUser, db: DB, s: S) -> SessionOut:
    limiter.check(f"hifz:session:{user.id}", 60)
    a, b = await _range(db, body.ayah_start, body.ayah_end)
    jti = secrets.token_urlsafe(16)
    expires = datetime.now(UTC) + timedelta(seconds=TOKEN_TTL)
    sid = await db.scalar(
        text("""insert into public.recitation_sessions
                  (user_id, plan_id, ayah_start_id, ayah_end_id, mode, token_jti, token_expires_at)
                values (:u, :p, :a, :b, :m, :j, :x) returning id"""),
        {"u": user.id, "p": body.plan_id, "a": a, "b": b, "m": body.mode, "j": jti, "x": expires},
    )
    await db.commit()
    token = jwt.encode(
        {
            "sid": str(sid),
            "jti": jti,
            "sub": str(user.id),
            "aud": "speech",
            "exp": int(time.time()) + TOKEN_TTL,
        },
        s.speech_token_secret,
        algorithm="HS256",
    )
    ws = f"{s.speech_public_url.rstrip('/')}/v1/recite" if s.speech_public_url else None
    return SessionOut(session_id=sid, token=token, expires_at=expires, ws_url=ws)


class MistakeOut(BaseModel):
    type: str
    verse_key: str | None
    position: int | None
    expected: str | None
    heard: str | None
    audio_url: str | None


class ReportOut(BaseModel):
    session_id: UUID
    ayah_start: str
    ayah_end: str
    started_at: datetime
    ended_at: datetime | None
    accuracy: float | None
    words_total: int | None
    words_correct: int | None
    model_version: str | None
    mistakes: list[MistakeOut]
    by_type: dict[str, int]
    weakest_ayah: str | None


@router.get("/sessions/{sid}")
async def report(sid: UUID, user: CurrentUser, db: DB) -> ReportOut:
    row = (
        await db.execute(
            text("""select r.id, sa.verse_key, ea.verse_key, r.started_at, r.ended_at, r.accuracy,
                           r.words_total, r.words_correct, r.model_version
                    from public.recitation_sessions r
                    join public.ayahs sa on sa.id = r.ayah_start_id join public.ayahs ea on ea.id = r.ayah_end_id
                    where r.id = :id and r.user_id = :u"""),
            {"id": sid, "u": user.id},
        )
    ).first()
    if row is None:
        raise HTTPException(404, "session not found")
    ms = (
        await db.execute(
            text("""select m.type, a.verse_key, w.position, m.expected_text, m.heard_text, w.audio_url
                    from public.recitation_mistakes m
                    left join public.words w on w.id = m.word_id left join public.ayahs a on a.id = w.ayah_id
                    where m.session_id = :id order by m.id"""),
            {"id": sid},
        )
    ).all()
    mistakes = [
        MistakeOut(
            type=m[0], verse_key=m[1], position=m[2], expected=m[3], heard=m[4], audio_url=m[5]
        )
        for m in ms
    ]
    by_type: dict[str, int] = {}
    per_ayah: dict[str, int] = {}
    for m in mistakes:
        by_type[m.type] = by_type.get(m.type, 0) + 1
        if m.verse_key:
            per_ayah[m.verse_key] = per_ayah.get(m.verse_key, 0) + 1
    weakest = max(per_ayah, key=lambda k: per_ayah[k]) if per_ayah else None
    return ReportOut(
        session_id=row[0],
        ayah_start=row[1],
        ayah_end=row[2],
        started_at=row[3],
        ended_at=row[4],
        accuracy=float(row[5]) if row[5] is not None else None,
        words_total=row[6],
        words_correct=row[7],
        model_version=row[8],
        mistakes=mistakes,
        by_type=by_type,
        weakest_ayah=weakest,
    )


class FrequentMistake(BaseModel):
    verse_key: str
    position: int
    expected: str
    count: int


@router.get("/mistakes")
async def frequent_mistakes(
    user: CurrentUser, db: DB, days: Annotated[int, Query(ge=1, le=365)] = 30
) -> list[FrequentMistake]:
    rows = await db.execute(
        text("""select a.verse_key, w.position, w.text_uthmani, count(*)
                from public.recitation_mistakes m
                join public.recitation_sessions r on r.id = m.session_id
                join public.words w on w.id = m.word_id join public.ayahs a on a.id = w.ayah_id
                where r.user_id = :u and r.started_at > now() - make_interval(days => :d)
                group by a.verse_key, a.id, w.position, w.text_uthmani
                order by count(*) desc, a.id, w.position limit 50"""),
        {"u": user.id, "d": days},
    )
    return [
        FrequentMistake(verse_key=r[0], position=r[1], expected=r[2], count=r[3])
        for r in rows.all()
    ]
