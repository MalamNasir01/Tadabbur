"""Reflection service: holds the NVIDIA key. The API calls it for grounded Q&A; batch drafting
runs as a job (`python -m tadabbur_jobs draft_reflections`)."""

import secrets
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from . import qa
from .llm import get_embedder, get_llm
from .settings import Settings, get_settings

settings = get_settings()
settings.assert_safe()
_engine = create_async_engine(settings.database_url, pool_pre_ping=True, pool_size=3)

app = FastAPI(title="Tadabbur Reflection", version="0.1.0")


async def db() -> AsyncIterator[AsyncSession]:
    async with async_sessionmaker(_engine, expire_on_commit=False)() as s:
        yield s


def internal(
    s: Annotated[Settings, Depends(get_settings)],
    x_internal_token: Annotated[str, Header()] = "",
) -> None:
    if s.internal_token and not secrets.compare_digest(x_internal_token, s.internal_token):
        raise HTTPException(401, "internal callers only")


class AskIn(BaseModel):
    verse_key: str = Field(pattern=r"^\d{1,3}:\d{1,3}$")
    question: str = Field(min_length=3, max_length=500)
    language: str = "en"


class AskPassage(BaseModel):
    id: int
    source_name: str
    ref: str | None


class AskOut(BaseModel):
    refused: bool
    answer: str
    refused_reason: str | None
    passages: list[AskPassage]
    is_sample: bool


class AskQuranIn(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    language: str = "en"


class AskQuranOut(AskOut):
    ayahs: list[str]


@app.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/internal/ask", dependencies=[Depends(internal)])
async def ask(
    body: AskIn,
    session: Annotated[AsyncSession, Depends(db)],
    s: Annotated[Settings, Depends(get_settings)],
) -> AskOut:
    a = await qa.ask(
        session,
        get_llm(s, bulk=True, fast=True),
        get_embedder(s),
        verse_key=body.verse_key,
        question=body.question,
        language=body.language,
        allow_sample=s.allow_sample_sources,
    )
    return AskOut(
        refused=a.refused,
        answer=a.answer,
        refused_reason=a.refused_reason,
        passages=[AskPassage(id=p.id, source_name=p.source_name, ref=p.ref) for p in a.passages],
        is_sample=any(p.is_sample for p in a.passages),
    )


@app.post("/internal/ask-quran", dependencies=[Depends(internal)])
async def ask_quran(
    body: AskQuranIn,
    session: Annotated[AsyncSession, Depends(db)],
    s: Annotated[Settings, Depends(get_settings)],
) -> AskQuranOut:
    a = await qa.ask_quran(
        session,
        get_llm(s, bulk=True, fast=True),
        get_embedder(s),
        question=body.question,
        language=body.language,
        allow_sample=s.allow_sample_sources,
    )
    return AskQuranOut(
        refused=a.refused,
        answer=a.answer,
        refused_reason=a.refused_reason,
        passages=[AskPassage(id=p.id, source_name=p.source_name, ref=p.ref) for p in a.passages],
        is_sample=any(p.is_sample for p in a.passages),
        ayahs=a.ayahs,
    )
