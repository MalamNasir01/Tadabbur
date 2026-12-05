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
from .retrieval import retrieve, retrieve_quran
from .schema import Passage

REFUSAL = "I can't answer that from the sources for this ayah. Please ask a qualified scholar."
MAX_WORDS = 120
QURAN_REFUSAL = "I can't answer that from the sources I have. Please ask a qualified scholar."
QURAN_MAX_WORDS = 150
_VERSE_REF = re.compile(r"\b(\d{1,3}:\d{1,3})\b")

_RULING_QUESTION = re.compile(
    r"\b(halal|haram|allowed|permissible|permitted|forbidden|fatwa|ruling|obligatory|sin|sinful|"
    # "Can I…?" asks for a verdict; "How can I…?" asks for guidance, which the sources can give.
    r"(?<!how )(?:can|may|should|must) i|am i allowed|is it ok)\b",
    re.IGNORECASE,
)


@dataclass
class Answer:
    refused: bool
    answer: str
    passages: list[Passage] = field(default_factory=list)
    refused_reason: str | None = None
    ayahs: list[str] = field(default_factory=list)  # whole-Quran answers: ayahs to open


def _refuse(reason: str, message: str = REFUSAL) -> Answer:
    return Answer(refused=True, answer=message, refused_reason=reason)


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


async def ask_quran(
    db: AsyncSession,
    llm: LLMClient,
    embedder: Embedder,
    *,
    question: str,
    language: str = "en",
    allow_sample: bool,
) -> Answer:
    """The Quran assistant: a general question about the Quran, answered only from tafsir
    passages found anywhere in the Quran, ≤ 150 words, with the ayahs it relied on. Same rules
    as `ask`: rulings refused before the model, every answer cited, otherwise the refusal."""

    def refuse(reason: str) -> Answer:
        return _refuse(reason, QURAN_REFUSAL)

    question = question.strip()[:500]
    if _RULING_QUESTION.search(question):
        return refuse("ruling")
    passages = await retrieve_quran(db, embedder, question, allow_sample=allow_sample, k=8)
    if not passages:
        return refuse("no_sources")
    system = (
        resources.files("tadabbur_reflection")
        .joinpath("prompts/ask_quran_v1.md")
        .read_text("utf-8")
        .replace("{language}", "English")
        .replace("{{", "{")
        .replace("}}", "}")
    )
    user = json.dumps(
        {
            "question": question,
            "passages": [
                {
                    "id": p.id,
                    "ayah": p.verse_key,
                    "translation": p.translation,
                    "source": p.source_name,
                    "text": p.text,
                }
                for p in passages
            ],
        },
        ensure_ascii=False,
    )
    try:
        out = parse_json((await llm.complete_json(system, user)).text)
    except ValueError:
        return refuse("invalid_output")
    answer = str(out.get("answer") or "").strip()
    by_id = {p.id: p for p in passages}
    used = [
        by_id[int(i)] for i in out.get("passage_ids", []) if str(i).isdigit() and int(i) in by_id
    ]
    if out.get("refused") or not answer:
        return refuse("model_refused")
    if not used:
        return refuse("no_citation")
    if len(answer.split()) > QURAN_MAX_WORDS:
        return refuse("too_long")
    if _RULING.search(answer):
        return refuse("ruling_language")
    given = {p.verse_key for p in passages}
    if any(ref not in given for ref in _VERSE_REF.findall(answer)):
        return refuse("unsupported_reference")  # an ayah number the sources didn't give
    source_text = " ".join(p.text for p in used)
    if _HADITH_MARKERS.search(answer) and overlap(answer, source_text) < 0.6:
        return refuse("unsupported_hadith")
    # Ayahs to open: those it relied on, then any other ayah it names from the passages.
    named = [ref for ref in _VERSE_REF.findall(answer) if ref in given]
    ayahs = list(dict.fromkeys([*(p.verse_key for p in used if p.verse_key), *named]))
    return Answer(refused=False, answer=answer, passages=used, ayahs=ayahs)
