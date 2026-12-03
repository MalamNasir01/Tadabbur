"""Circles, Teacher Mode, revision queue and voice-note transcription (§10, M4).

Membership, joins and assignments are written here (service role) so the rules live in one
place: creators become the circle's teacher; teachers see a student's report only while that
student shares with teachers (consent `teacher_share`); kid-mode accounts can't use circles.
"""

import logging
import secrets
from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from . import content
from .account import admin_client
from .auth import CurrentUser, User
from .db import session
from .ratelimit import limiter
from .settings import Settings, get_settings

log = logging.getLogger("tadabbur.api")
router = APIRouter(prefix="/v1", tags=["circles"])
DB = Annotated[AsyncSession, Depends(session)]
VerseKey = Annotated[str, Field(pattern=r"^\d{1,3}:\d{1,3}$")]
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I: easy to read aloud


async def _no_kid_mode(db: AsyncSession, user: User) -> None:
    if await db.scalar(text("select kid_mode from public.profiles where id = :u"), {"u": user.id}):
        raise HTTPException(403, "Circles are turned off in kid mode")


async def _role(db: AsyncSession, circle: UUID, user: User) -> str | None:
    r = await db.scalar(
        text("select role from public.circle_members where circle_id = :c and user_id = :u"),
        {"c": circle, "u": user.id},
    )
    return str(r) if r else None


# ---------------------------------------------------------------- Revision queue


class ReviewItem(BaseModel):
    verse_key: str
    due_at: datetime
    interval_days: int
    last_result: int | None
    mistake_weight: float


class ReviewQueue(BaseModel):
    due_count: int
    items: list[ReviewItem]


@router.get("/hifz/review-queue")
async def review_queue(user: CurrentUser, db: DB) -> ReviewQueue:
    rows = await db.execute(
        text("""select a.verse_key, r.due_at, r.interval_days, r.last_result, r.mistake_weight
                from public.review_items r join public.ayahs a on a.id = r.unit_id
                where r.user_id = :u and r.unit_type = 'ayah'
                order by r.due_at, r.mistake_weight desc limit 30"""),
        {"u": user.id},
    )
    items = [
        ReviewItem(
            verse_key=r[0],
            due_at=r[1],
            interval_days=r[2],
            last_result=r[3],
            mistake_weight=round(float(r[4]), 2),
        )
        for r in rows.all()
    ]
    due = await db.scalar(
        text("select count(*) from public.review_items where user_id = :u and due_at <= now()"),
        {"u": user.id},
    )
    return ReviewQueue(due_count=int(due or 0), items=items)


# ---------------------------------------------------------------- Circles


class CircleIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class CircleOut(BaseModel):
    id: UUID
    name: str
    invite_code: str
    role: str
    members: int


class JoinIn(BaseModel):
    invite_code: str = Field(min_length=4, max_length=12)


@router.post("/circles")
async def create_circle(body: CircleIn, user: CurrentUser, db: DB) -> CircleOut:
    await _no_kid_mode(db, user)
    limiter.check(f"circles:create:{user.id}", 10)
    code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))
    cid = await db.scalar(
        text(
            "insert into public.circles (name, invite_code, created_by) values (:n, :c, :u) returning id"
        ),
        {"n": body.name.strip(), "c": code, "u": user.id},
    )
    await db.execute(
        text(
            "insert into public.circle_members (circle_id, user_id, role) values (:c, :u, 'teacher')"
        ),
        {"c": cid, "u": user.id},
    )
    await db.commit()
    return CircleOut(id=cid, name=body.name.strip(), invite_code=code, role="teacher", members=1)


@router.post("/circles/join")
async def join_circle(body: JoinIn, user: CurrentUser, db: DB) -> CircleOut:
    await _no_kid_mode(db, user)
    limiter.check(f"circles:join:{user.id}", 30)  # slows down code guessing
    row = (
        await db.execute(
            text("select id, name, invite_code from public.circles where invite_code = :c"),
            {"c": body.invite_code.strip().upper()},
        )
    ).first()
    if row is None:
        raise HTTPException(404, "No circle with that code")
    await db.execute(
        text("""insert into public.circle_members (circle_id, user_id, role) values (:c, :u, 'member')
                on conflict do nothing"""),
        {"c": row[0], "u": user.id},
    )
    await db.commit()
    n = await db.scalar(
        text("select count(*) from public.circle_members where circle_id = :c"), {"c": row[0]}
    )
    return CircleOut(
        id=row[0],
        name=row[1],
        invite_code=row[2],
        role=await _role(db, row[0], user) or "member",
        members=int(n or 0),
    )


@router.get("/circles")
async def my_circles(user: CurrentUser, db: DB) -> list[CircleOut]:
    rows = await db.execute(
        text("""select c.id, c.name, c.invite_code, m.role,
                       (select count(*) from public.circle_members x where x.circle_id = c.id)
                from public.circle_members m join public.circles c on c.id = m.circle_id
                where m.user_id = :u order by c.created_at desc"""),
        {"u": user.id},
    )
    return [
        CircleOut(id=r[0], name=r[1], invite_code=r[2], role=r[3], members=r[4]) for r in rows.all()
    ]


class PostOut(BaseModel):
    id: UUID
    author: str
    mine: bool
    body: str
    verse_key: str | None
    created_at: datetime


class AssignmentOut(BaseModel):
    id: UUID
    title: str
    ayah_start: str
    ayah_end: str
    due_at: datetime | None
    submitted: bool


class MemberOut(BaseModel):
    user_id: UUID
    name: str
    role: str
    shares_reports: bool


class FeedOut(BaseModel):
    circle: CircleOut
    daily_ayah: str | None
    posts: list[PostOut]
    assignments: list[AssignmentOut]
    members: list[MemberOut]  # names for everyone; report-sharing status shown to teachers only


@router.get("/circles/{cid}/feed")
async def feed(cid: UUID, user: CurrentUser, db: DB) -> FeedOut:
    role = await _role(db, cid, user)
    if role is None:
        raise HTTPException(404, "circle not found")
    c = (
        await db.execute(
            text("select id, name, invite_code from public.circles where id = :c"), {"c": cid}
        )
    ).one()
    n = await db.scalar(
        text("select count(*) from public.circle_members where circle_id = :c"), {"c": cid}
    )
    posts = await db.execute(
        text("""select p.id, coalesce(pr.display_name, 'Member'), p.user_id = :u, p.body, a.verse_key, p.created_at
                from public.circle_posts p left join public.profiles pr on pr.id = p.user_id
                left join public.ayahs a on a.id = p.ayah_id
                where p.circle_id = :c order by p.created_at desc limit 50"""),
        {"c": cid, "u": user.id},
    )
    asg = await db.execute(
        text("""select x.id, x.title, sa.verse_key, ea.verse_key, x.due_at,
                       exists (select 1 from public.assignment_submissions s where s.assignment_id = x.id and s.user_id = :u)
                from public.assignments x join public.ayahs sa on sa.id = x.ayah_start_id
                join public.ayahs ea on ea.id = x.ayah_end_id
                where x.circle_id = :c order by x.created_at desc"""),
        {"c": cid, "u": user.id},
    )
    members = await db.execute(
        text("""select m.user_id, coalesce(pr.display_name, 'Member'), m.role, public.has_consent(m.user_id, 'teacher_share')
                from public.circle_members m left join public.profiles pr on pr.id = m.user_id
                where m.circle_id = :c order by m.role desc, m.joined_at"""),
        {"c": cid},
    )
    daily = await content.daily_ayah_key(db, "en", date.today())
    return FeedOut(
        circle=CircleOut(id=c[0], name=c[1], invite_code=c[2], role=role, members=int(n or 0)),
        daily_ayah=daily,
        posts=[
            PostOut(id=p[0], author=p[1], mine=p[2], body=p[3], verse_key=p[4], created_at=p[5])
            for p in posts.all()
        ],
        assignments=[
            AssignmentOut(
                id=a[0], title=a[1], ayah_start=a[2], ayah_end=a[3], due_at=a[4], submitted=a[5]
            )
            for a in asg.all()
        ],
        members=[
            MemberOut(
                user_id=m[0], name=m[1], role=m[2], shares_reports=bool(m[3]) and role == "teacher"
            )
            for m in members.all()
        ],
    )


class AssignmentIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    ayah_start: VerseKey
    ayah_end: VerseKey
    due_at: datetime | None = None


@router.post("/circles/{cid}/assignments")
async def create_assignment(
    cid: UUID, body: AssignmentIn, user: CurrentUser, db: DB
) -> AssignmentOut:
    if await _role(db, cid, user) != "teacher":
        raise HTTPException(403, "only the circle's teacher can set assignments")
    ids = (
        await db.execute(
            text(
                "select (select id from public.ayahs where verse_key = :a), (select id from public.ayahs where verse_key = :b)"
            ),
            {"a": body.ayah_start, "b": body.ayah_end},
        )
    ).one()
    if ids[0] is None or ids[1] is None or ids[1] < ids[0]:
        raise HTTPException(422, "choose a valid ayah range from the launch selection")
    aid = await db.scalar(
        text("""insert into public.assignments (circle_id, created_by, title, ayah_start_id, ayah_end_id, due_at)
                values (:c, :u, :t, :a, :b, :d) returning id"""),
        {
            "c": cid,
            "u": user.id,
            "t": body.title.strip(),
            "a": ids[0],
            "b": ids[1],
            "d": body.due_at,
        },
    )
    await db.commit()
    return AssignmentOut(
        id=aid,
        title=body.title.strip(),
        ayah_start=body.ayah_start,
        ayah_end=body.ayah_end,
        due_at=body.due_at,
        submitted=False,
    )


class SubmitIn(BaseModel):
    session_id: UUID


@router.post("/assignments/{aid}/submit")
async def submit(aid: UUID, body: SubmitIn, user: CurrentUser, db: DB) -> dict[str, str]:
    a = (
        await db.execute(
            text(
                "select circle_id, ayah_start_id, ayah_end_id from public.assignments where id = :a"
            ),
            {"a": aid},
        )
    ).first()
    if a is None or await _role(db, a[0], user) is None:
        raise HTTPException(404, "assignment not found")
    ok = await db.scalar(
        text("""select exists (select 1 from public.recitation_sessions where id = :s and user_id = :u
                and ended_at is not null and ayah_start_id <= :b and ayah_end_id >= :a)"""),
        {"s": body.session_id, "u": user.id, "a": a[1], "b": a[2]},
    )
    if not ok:
        raise HTTPException(422, "submit a finished recitation session that covers the assignment")
    await db.execute(
        text("""insert into public.assignment_submissions (assignment_id, user_id, session_id) values (:a, :u, :s)
                on conflict (assignment_id, user_id) do update set session_id = excluded.session_id, submitted_at = now()"""),
        {"a": aid, "u": user.id, "s": body.session_id},
    )
    await db.commit()
    return {"status": "submitted"}


class StudentSession(BaseModel):
    ayah_start: str
    ayah_end: str
    accuracy: float | None
    started_at: datetime


class StudentReport(BaseModel):
    student: str
    sessions: list[StudentSession]
    submissions: list[dict[str, object]]
    frequent_mistakes: list[dict[str, object]]


@router.get("/teacher/students/{sid}/report")
async def student_report(sid: UUID, circle_id: UUID, user: CurrentUser, db: DB) -> StudentReport:
    if await _role(db, circle_id, user) != "teacher":
        raise HTTPException(403, "only the circle's teacher can see student reports")
    member = await db.scalar(
        text(
            "select exists (select 1 from public.circle_members where circle_id = :c and user_id = :s)"
        ),
        {"c": circle_id, "s": sid},
    )
    if not member:
        raise HTTPException(404, "student not in this circle")
    if not await db.scalar(text("select public.has_consent(:s, 'teacher_share')"), {"s": sid}):
        raise HTTPException(403, "This student hasn't chosen to share reports with teachers")
    name = await db.scalar(
        text("select coalesce(display_name, 'Member') from public.profiles where id = :s"),
        {"s": sid},
    )
    sessions = await db.execute(
        text("""select sa.verse_key, ea.verse_key, r.accuracy, r.started_at from public.recitation_sessions r
                join public.ayahs sa on sa.id = r.ayah_start_id join public.ayahs ea on ea.id = r.ayah_end_id
                where r.user_id = :s and r.ended_at is not null order by r.started_at desc limit 10"""),
        {"s": sid},
    )
    subs = await db.execute(
        text("""select x.title, r.accuracy, s.submitted_at from public.assignment_submissions s
                join public.assignments x on x.id = s.assignment_id
                left join public.recitation_sessions r on r.id = s.session_id
                where s.user_id = :s and x.circle_id = :c order by s.submitted_at desc"""),
        {"s": sid, "c": circle_id},
    )
    mistakes = await db.execute(
        text("""select a.verse_key, w.text_uthmani, count(*) from public.recitation_mistakes m
                join public.recitation_sessions r on r.id = m.session_id
                join public.words w on w.id = m.word_id join public.ayahs a on a.id = w.ayah_id
                where r.user_id = :s group by a.verse_key, a.id, w.text_uthmani order by count(*) desc limit 10"""),
        {"s": sid},
    )
    return StudentReport(
        student=str(name or "Member"),
        sessions=[
            StudentSession(
                ayah_start=r[0],
                ayah_end=r[1],
                accuracy=float(r[2]) if r[2] is not None else None,
                started_at=r[3],
            )
            for r in sessions.all()
        ],
        submissions=[
            {
                "title": s[0],
                "accuracy": float(s[1]) if s[1] is not None else None,
                "submitted_at": s[2].isoformat(),
            }
            for s in subs.all()
        ],
        frequent_mistakes=[
            {"verse_key": m[0], "word": m[1], "count": m[2]} for m in mistakes.all()
        ],
    )


# ---------------------------------------------------------------- Voice notes


class TranscribeIn(BaseModel):
    path: str = Field(min_length=3, max_length=300, pattern=r"^[0-9a-f-]{36}/[\w.-]+$")
    language: Literal["en", "ha", "ar"] | None = None


class TranscribeOut(BaseModel):
    transcript: str | None
    status: str


def speech_http_url(s: Settings) -> str:
    if s.speech_url:
        return s.speech_url.rstrip("/")
    if s.speech_public_url:
        return s.speech_public_url.replace("wss://", "https://", 1).replace("ws://", "http://", 1)
    return ""


async def fetch_note_audio(s: Settings, path: str) -> bytes | None:  # replaced in tests
    if not s.supabase_service_role_key:
        return None
    async with await admin_client(s) as c:
        r = await c.get(f"/storage/v1/object/notes-audio/{path}")
    return r.content if r.status_code == 200 else None


async def speech_transcribe(s: Settings, audio: bytes, language: str | None) -> TranscribeOut:
    url = speech_http_url(s)
    if not url or not s.internal_token:
        return TranscribeOut(transcript=None, status="pending_provider")
    async with httpx.AsyncClient(timeout=180) as c:
        r = await c.post(
            f"{url}/v1/notes/transcribe",
            params={"language": language} if language else None,
            content=audio,
            headers={
                "X-Internal-Token": s.internal_token,
                "Content-Type": "application/octet-stream",
            },
        )
    r.raise_for_status()
    d = r.json()
    return TranscribeOut(transcript=d.get("transcript"), status=d.get("status", "done"))


@router.post("/notes/transcribe")
async def transcribe(
    body: TranscribeIn, user: CurrentUser, s: Annotated[Settings, Depends(get_settings)]
) -> TranscribeOut:
    """Voice note → transcript with the multilingual Whisper on our speech service (English,
    Hausa). Audio goes Storage → API → speech in memory and is never copied (DECISIONS #65). If
    transcription fails the note is still kept and can be transcribed later."""
    if not body.path.startswith(f"{user.id}/"):
        raise HTTPException(403, "that note isn't yours")
    audio = await fetch_note_audio(s, body.path)
    if audio is None:
        return TranscribeOut(transcript=None, status="pending_provider")
    try:
        return await speech_transcribe(s, audio, body.language)
    except httpx.HTTPError:
        log.warning("voice-note transcription failed", exc_info=True)
        return TranscribeOut(transcript=None, status="failed")
