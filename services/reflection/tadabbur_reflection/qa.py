"""Grounded Q&A about one ayah (§11.2). Answers only from retrieved passages, ≤ 120 words, with
citations; otherwise returns the fixed refusal. Rulings are refused before the model is called."""

import json
import re
from dataclasses import dataclass, field
from importlib import resources

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .checks import _HADITH_MARKERS, _RULING, overlap
from .llm import Embedder, LLMClient, parse_json
from .retrieval import retrieve
from .schema import Passage

REFUSAL = "I can't answer that from the sources for this ayah. Please ask a qualified scholar."
MAX_WORDS = 120

_RULING_QUESTION = re.compile(
    r"\b(halal|haram|allowed|permissible|permitted|forbidden|fatwa|ruling|obligatory|sin|sinful|"
    r"can i|may i|should i|must i|am i allowed|is it ok)\b",
    re.IGNORECASE,
)


@dataclass
class Answer:
    refused: bool
    answer: str
    passages: list[Passage] = field(default_factory=list)
    refused_reason: str | None = None


def _refuse(reason: str) -> Answer:
    return Answer(refused=True, answer=REFUSAL, refused_reason=reason)


async def ask(
    db: AsyncSession,
    llm: LLMClient,
    embedder: Embedder,
    *,
    verse_key: str,
    question: str,
    language: str = "en",
    allow_sample: bool,
) -> Answer:
    question = question.strip()[:500]
    if _RULING_QUESTION.search(question):
        return _refuse("ruling")
    ayah_id = await db.scalar(
        text("select id from public.ayahs where verse_key = :k"), {"k": verse_key}
    )
    if ayah_id is None:
        return _refuse("unknown_ayah")
    passages = await retrieve(db, embedder, int(ayah_id), question, allow_sample=allow_sample, k=6)
    if not passages:
        return _refuse("no_sources")

    system = (
        resources.files("tadabbur_reflection")
        .joinpath("prompts/ask_v1.md")
        .read_text("utf-8")
        .replace("{language}", "English")
        .replace("{{", "{")
        .replace("}}", "}")
    )
    user = json.dumps(
        {
            "ayah": verse_key,
            "question": question,
            "passages": [{"id": p.id, "source": p.source_name, "text": p.text} for p in passages],
        },
        ensure_ascii=False,
    )
    try:
        out = parse_json((await llm.complete_json(system, user)).text)
    except ValueError:
        return _refuse("invalid_output")

    answer = str(out.get("answer") or "").strip()
    by_id = {p.id: p for p in passages}
    used = [
        by_id[int(i)] for i in out.get("passage_ids", []) if str(i).isdigit() and int(i) in by_id
    ]
    if out.get("refused") or not answer:
        return _refuse("model_refused")
    if not used:
        return _refuse("no_citation")
    if len(answer.split()) > MAX_WORDS:
        return _refuse("too_long")
    if _RULING.search(answer):
        return _refuse("ruling_language")
    source_text = " ".join(p.text for p in used)
    if _HADITH_MARKERS.search(answer) and overlap(answer, source_text) < 0.6:
        return _refuse("unsupported_hadith")
    return Answer(refused=False, answer=answer, passages=used)
