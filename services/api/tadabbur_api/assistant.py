"""The Quran assistant (the round "Ask" button in the app).

- POST /v1/assistant/ask         a general question about the Quran → answer + ayahs to open
- POST /v1/assistant/transcribe  a spoken question (audio body) → text the user can edit and send
- POST /v1/search/voice          a few seconds of recitation (audio body) → the ayahs it matches

Questions follow the same rules as Ask on one ayah (§11.2): answers only from tafsir passages,
with sources, never rulings; off in kid mode; logged without the user. Audio is passed through
to the speech service in memory and never stored (§5.4). Recite-to-find works in kid mode: it
shows ayahs, nothing free-text.
"""

import hashlib
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .auth import CurrentUser
from .circles import speech_http_url
from .db import session
from .ratelimit import limiter
from .settings import Settings, get_settings
from .user import AskSource, redact, reflection_client

router = APIRouter(prefix="/v1", tags=["assistant"])
DB = Annotated[AsyncSession, Depends(session)]
S = Annotated[Settings, Depends(get_settings)]
Lang = Literal["en", "ha", "ar"]
MAX_AUDIO_BYTES = 2_000_000  # about a minute of phone audio (AAC); the app sends seconds


async def speech_client(s: S) -> httpx.AsyncClient | None:  # overridden in tests
    url = speech_http_url(s)
    return httpx.AsyncClient(base_url=url, timeout=120) if url and s.internal_token else None


class AyahLink(BaseModel):
    verse_key: str
    surah: int
    ayah: int
    surah_name: str
    text_uthmani: str
    translation: str | None


async def ayah_links(db: AsyncSession, keys: list[str], lang: str) -> list[AyahLink]:
    """Names, Arabic and a translation for each ayah, in the order given (unknown keys dropped)."""
    if not keys:
        return []
    rows = await db.execute(
        text("""select a.verse_key, a.surah, a.ayah, s.name_simple, a.text_uthmani,
                       coalesce(
                         (select t.text from public.translations t where t.ayah_id = a.id
                          and t.language = :lang order by t.resource_id limit 1),
                         (select t.text from public.translations t where t.ayah_id = a.id
                          and t.language = 'en' order by t.resource_id limit 1))
                from public.ayahs a join public.surahs s on s.number = a.surah
                where a.verse_key = any(:k)"""),
        {"k": keys, "lang": lang},
    )
    by_key = {
        r[0]: AyahLink(
            verse_key=r[0],
            surah=r[1],
            ayah=r[2],
            surah_name=r[3],
            text_uthmani=r[4],
            translation=r[5],
        )
        for r in rows.all()
    }
    return [by_key[k] for k in keys if k in by_key]


async def _kid_mode(db: AsyncSession, user_id: object) -> bool:
    return bool(
        await db.scalar(text("select kid_mode from public.profiles where id = :u"), {"u": user_id})
    )


def _ip(request: Request) -> str:
    return request.client.host if request.client else "?"


async def _audio(request: Request) -> bytes:
    body = await request.body()
    if not body:
        raise HTTPException(400, "no audio")
    if len(body) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "recording too long")
    return body


# ------------------------------------------------------------------ questions


class AssistantAskIn(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    lang: Lang = "en"  # the app's language: ayah translations come back in it


class AssistantAskOut(BaseModel):
    refused: bool
    answer: str
    sources: list[AskSource]
    ayahs: list[AyahLink]
    is_sample: bool


@router.post("/assistant/ask")
async def assistant_ask(
    body: AssistantAskIn,
    request: Request,
    user: CurrentUser,
    db: DB,
    s: S,
    client: Annotated[httpx.AsyncClient, Depends(reflection_client)],
) -> AssistantAskOut:
    limiter.check(f"ask:user:{user.id}", s.ask_per_user_per_hour)
    limiter.check(f"ask:ip:{_ip(request)}", s.ask_per_ip_per_hour)
    if await _kid_mode(db, user.id):
        raise HTTPException(403, "Questions are turned off in kid mode")
    async with client:
        r = await client.post(
            "/internal/ask-quran",
            # Answers are in English for now: Hausa answers would be unreviewed AI-written
            # religious text (§5.2, DECISIONS #77). Ayah translations still follow `lang`.
            json={"question": body.question, "language": "en"},
            headers={"X-Internal-Token": s.internal_token},
        )
    if r.status_code != 200:
        raise HTTPException(503, "The assistant is unavailable right now")
    out = r.json()
    # Anonymous log for editorial review: no user id, no ayah (a general question).
    await db.execute(
        text("""insert into public.ask_logs (ayah_id, question_hash, question_redacted, answered, refused_reason)
                values (null, :h, :q, :ans, :why)"""),
        {
            "h": hashlib.sha256(body.question.strip().lower().encode()).hexdigest(),
            "q": redact(body.question),
            "ans": not out["refused"],
            "why": out.get("refused_reason"),
        },
    )
    await db.commit()
    return AssistantAskOut(
        refused=out["refused"],
        answer=out["answer"],
        sources=[
            AskSource(display_ref=p.get("ref") or p["source_name"], source_name=p["source_name"])
            for p in out["passages"]
        ],
        ayahs=await ayah_links(db, list(out.get("ayahs", [])), body.lang),
        is_sample=out.get("is_sample", False),
    )


# ------------------------------------------------------------------ spoken questions


class SpokenOut(BaseModel):
    text: str | None
    status: str  # done | empty | loading | unavailable


@router.post("/assistant/transcribe")
async def assistant_transcribe(
    request: Request,
    user: CurrentUser,
    db: DB,
    s: S,
    client: Annotated[httpx.AsyncClient | None, Depends(speech_client)],
    language: Annotated[Lang | None, Query()] = None,
) -> SpokenOut:
    limiter.check(f"voice:user:{user.id}", s.voice_per_user_per_hour)
    limiter.check(f"voice:ip:{_ip(request)}", s.voice_per_ip_per_hour)
    if await _kid_mode(db, user.id):
        raise HTTPException(403, "Questions are turned off in kid mode")
    audio = await _audio(request)
    if client is None:
        return SpokenOut(text=None, status="unavailable")
    try:
        async with client:
            r = await client.post(
                "/v1/notes/transcribe",
                params={"language": language} if language else None,
                content=audio,
                headers={
                    "X-Internal-Token": s.internal_token,
                    "Content-Type": "application/octet-stream",
                },
            )
        r.raise_for_status()
    except httpx.HTTPError:
        return SpokenOut(text=None, status="unavailable")
    d = r.json()
    status = str(d.get("status", "done"))
    return SpokenOut(text=d.get("transcript"), status="unavailable" if status == "mock" else status)


# ------------------------------------------------------------------ recite to find


class VoiceMatch(AyahLink):
    end: str  # last ayah heard (recitation may run into the next ayah)
    score: float


class VoiceSearchOut(BaseModel):
    status: str  # done | not_found | empty | loading | unavailable
    matches: list[VoiceMatch]


@router.post("/search/voice")
async def search_voice(
    request: Request,
    user: CurrentUser,
    db: DB,
    s: S,
    client: Annotated[httpx.AsyncClient | None, Depends(speech_client)],
    lang: Annotated[Lang, Query()] = "en",
) -> VoiceSearchOut:
    limiter.check(f"voice:user:{user.id}", s.voice_per_user_per_hour)
    limiter.check(f"voice:ip:{_ip(request)}", s.voice_per_ip_per_hour)
    audio = await _audio(request)
    if client is None:
        return VoiceSearchOut(status="unavailable", matches=[])
    try:
        async with client:
            r = await client.post(
                "/v1/identify",
                content=audio,
                headers={
                    "X-Internal-Token": s.internal_token,
                    "Content-Type": "application/octet-stream",
                },
            )
        r.raise_for_status()
    except httpx.HTTPError:
        return VoiceSearchOut(status="unavailable", matches=[])
    d = r.json()
    found = list(d.get("matches", []))
    links = {a.verse_key: a for a in await ayah_links(db, [str(m["start"]) for m in found], lang)}
    matches = [
        VoiceMatch(**links[m["start"]].model_dump(), end=str(m["end"]), score=float(m["score"]))
        for m in found
        if m["start"] in links
    ]
    return VoiceSearchOut(status=str(d.get("status", "done")), matches=matches)
