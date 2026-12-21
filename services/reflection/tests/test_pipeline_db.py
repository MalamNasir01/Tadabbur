"""Drafting pipeline and Q&A against local Supabase (seeded). Skipped without a database unless
REQUIRE_DB=1 (CI). Everything runs inside a transaction that is rolled back."""

import os
import socket
from collections.abc import AsyncIterator

import httpx
import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from tadabbur_reflection import drafting, qa
from tadabbur_reflection.llm import LLMResult, MockEmbedder, MockLLM
from tadabbur_reflection.retrieval import embed_missing, retrieve, retrieve_quran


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

URL = "postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres"
EMB = MockEmbedder(2048)


@pytest.fixture
async def db() -> AsyncIterator[AsyncSession]:
    engine = create_async_engine(URL)
    async with engine.connect() as conn:
        trans = await conn.begin()
        s = AsyncSession(bind=conn, join_transaction_mode="create_savepoint")
        try:
            yield s
        finally:
            await s.close()
            await trans.rollback()
    await engine.dispose()


async def test_retrieval_only_returns_passages_for_that_ayah(db: AsyncSession) -> None:
    await embed_missing(db, EMB, allow_sample=True, limit=50)
    aid = await db.scalar(text("select id from ayahs where verse_key = '112:1'"))
    ps = await retrieve(db, EMB, int(aid), "Say He is Allah, One", allow_sample=True)
    assert ps and all("112:1" in (p.ref or "") for p in ps)


async def test_quran_retrieval_searches_every_ayah_with_refs_and_translations(
    db: AsyncSession,
) -> None:
    await embed_missing(db, EMB, allow_sample=True, limit=200)
    # A sentence only Surat al-Ikhlas has: CI now seeds the whole Quran (6,236 ayahs), where a
    # general one ("Allah is One") ranks long ayahs that repeat "Allah" first.
    ps = await retrieve_quran(db, EMB, "He neither begets nor is born", allow_sample=True)
    assert ps and len(ps) <= 8
    assert all(p.verse_key and p.translation for p in ps)
    # The keyword route finds Surat al-Ikhlas by its English translation.
    assert any(p.verse_key and p.verse_key.startswith("112:") for p in ps)
    only_licensed = await retrieve_quran(db, EMB, "Allah is One", allow_sample=False)
    assert not any(p.is_sample for p in only_licensed)


class DownEmbedder:
    """NVIDIA's embedding endpoint when it is "DEGRADED" (2026-12-21)."""

    dims = 2048

    async def embed(self, texts: list[str], input_type: str) -> list[list[float]]:
        req = httpx.Request("POST", "https://integrate.api.nvidia.com/v1/embeddings")
        raise httpx.HTTPStatusError(
            "400 DEGRADED", request=req, response=httpx.Response(400, request=req)
        )


async def test_questions_fall_back_to_keywords_when_embeddings_are_down(
    db: AsyncSession,
) -> None:
    aid = await db.scalar(text("select id from ayahs where verse_key = '112:1'"))
    ps = await retrieve(db, DownEmbedder(), int(aid), "Who is Allah?", allow_sample=True)  # type: ignore[arg-type]
    assert ps and all("112:1" in (p.ref or "") for p in ps)
    found = await retrieve_quran(
        db,
        DownEmbedder(),  # type: ignore[arg-type]
        "He neither begets nor is born",
        allow_sample=True,
    )
    assert found and all(p.verse_key and p.translation for p in found)
    assert any(p.verse_key and p.verse_key.startswith("112:") for p in found)


async def test_sample_passages_are_refused_when_not_allowed(db: AsyncSession) -> None:
    aid = await db.scalar(text("select id from ayahs where verse_key = '112:1'"))
    # Licensed / public-domain passages (e.g. al-Baghawi) may come back; SAMPLE ones never.
    ps = await retrieve(db, EMB, int(aid), "x", allow_sample=False)
    assert not any(p.source_name.startswith("SAMPLE") for p in ps)


async def test_draft_is_saved_auto_checked_with_citations_and_is_idempotent(
    db: AsyncSession,
) -> None:
    out = await drafting.draft_ayah(
        db, MockLLM(), EMB, verse_key="112:2", allow_sample=True, force=True
    )
    assert out.status == "auto_checked"
    assert len(out.reflection_ids) == 5
    uncited = await db.scalar(
        text("""select count(*) from reflections r, jsonb_array_elements_text(r.body_json->'sentences')
                with ordinality s(t, i)
                where r.id = any(:ids) and not exists (select 1 from citations c
                  where c.reflection_id = r.id and c.sentence_index = s.i - 1)"""),
        {"ids": out.reflection_ids},
    )
    assert uncited == 0
    assert await db.scalar(
        text("select bool_and(is_sample) from reflections where id = any(:ids)"),
        {"ids": out.reflection_ids},
    )
    again = await drafting.draft_ayah(db, MockLLM(), EMB, verse_key="112:2", allow_sample=True)
    assert again.status == "skipped"


class BadLLM:
    model_id = "bad"

    def __init__(self, payload: str) -> None:
        self.payload = payload

    async def complete_json(self, system: str, user: str) -> LLMResult:
        return LLMResult(self.payload, self.model_id, 10, 20)


async def test_invalid_json_is_flagged_not_saved(db: AsyncSession) -> None:
    out = await drafting.draft_ayah(
        db, BadLLM("not json"), EMB, verse_key="112:3", allow_sample=True, force=True
    )
    assert out.status == "invalid"
    assert out.reflection_ids == []


async def test_run_logs_tokens(db: AsyncSession) -> None:
    import json

    payload = json.dumps(
        {
            "meaning_summary": "x",
            "context": {},
            "lessons": ["a", "b"],
            "action": "y",
            "teach_child": "z",
            "citations": [],
        }
    )
    totals = await drafting.run(db, BadLLM(payload), EMB, ["112:4"], allow_sample=True, force=True)
    assert totals.flagged == 1 and totals.tokens_in == 10
    row = (
        await db.execute(
            text(
                "select tokens_in, tokens_out, ayahs_flagged from draft_runs order by id desc limit 1"
            )
        )
    ).one()
    assert tuple(row) == (10, 20, 1)


async def test_ask_refuses_rulings_before_calling_the_model(db: AsyncSession) -> None:
    a = await qa.ask(
        db,
        BadLLM("should not be called"),
        EMB,
        verse_key="1:5",
        question="Is it haram to skip this?",
        allow_sample=True,
    )
    assert a.refused and a.answer == qa.REFUSAL and a.refused_reason == "ruling"


async def test_ask_answers_with_citations(db: AsyncSession) -> None:
    a = await qa.ask(
        db,
        MockLLM(),
        EMB,
        verse_key="1:5",
        question="What does this ayah say about help?",
        allow_sample=True,
    )
    assert not a.refused and a.passages


async def test_ask_refuses_uncited_or_long_answers(db: AsyncSession) -> None:
    import json

    uncited = BadLLM(json.dumps({"refused": False, "answer": "Something.", "passage_ids": []}))
    a = await qa.ask(
        db, uncited, EMB, verse_key="1:5", question="What is the meaning?", allow_sample=True
    )
    assert a.refused and a.refused_reason == "no_citation"
