"""draft_reflections: retrieve → draft (strict JSON) → automatic checks → save for review.

Idempotent: an ayah that already has a live draft in that language is skipped unless `force`.
Every run is logged in `draft_runs` with token usage (§11.2)."""

import json
import logging
from dataclasses import dataclass, field
from importlib import resources

from pydantic import ValidationError
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .checks import CheckResult, Issue, check_draft
from .llm import Embedder, LLMClient, parse_json
from .retrieval import retrieve
from .schema import Draft, Passage

log = logging.getLogger("tadabbur.drafting")

PROMPT_VERSION = "draft_v1"
LANGUAGES = {"en": "English"}


def system_prompt(language: str) -> str:
    raw = resources.files("tadabbur_reflection").joinpath("prompts/draft_v1.md").read_text("utf-8")
    return raw.replace("{language}", LANGUAGES.get(language, "English"))


def user_prompt(verse_key: str, translation: str, passages: list[Passage]) -> str:
    return json.dumps(
        {
            "ayah": verse_key,
            "translation": translation,
            "passages": [
                {
                    "id": p.id,
                    "source": p.source_name,
                    "type": p.source_type,
                    "ref": p.ref,
                    "grading": p.grading,
                    "text": p.text,
                }
                for p in passages
            ],
        },
        ensure_ascii=False,
    )


@dataclass
class DraftOutcome:
    verse_key: str
    status: str  # auto_checked | draft_ai | skipped | no_passages | invalid
    check: CheckResult | None = None
    reflection_ids: list[int] = field(default_factory=list)


@dataclass
class RunTotals:
    drafted: int = 0
    flagged: int = 0
    tokens_in: int = 0
    tokens_out: int = 0
    outcomes: list[DraftOutcome] = field(default_factory=list)


async def draft_ayah(
    db: AsyncSession,
    llm: LLMClient,
    embedder: Embedder,
    *,
    verse_key: str,
    language: str = "en",
    allow_sample: bool,
    force: bool = False,
    totals: RunTotals | None = None,
) -> DraftOutcome:
    totals = totals or RunTotals()
    row = (
        await db.execute(
            text("""select a.id, t.text from public.ayahs a
                    left join public.translations t on t.ayah_id = a.id and t.language = 'en'
                    where a.verse_key = :k order by t.resource_id limit 1"""),
            {"k": verse_key},
        )
    ).first()
    if row is None:
        raise ValueError(f"unknown ayah {verse_key}")
    ayah_id, translation = int(row[0]), str(row[1] or "")

    if not force:
        live = await db.scalar(
            text("""select count(*) from public.reflections where ayah_id = :a and language = :l
                    and status <> 'rejected' and coalesce(model_id, '') <> 'sample'"""),
            {"a": ayah_id, "l": language},
        )
        if live:
            return DraftOutcome(verse_key, "skipped")

    passages = await retrieve(
        db, embedder, ayah_id, translation or verse_key, allow_sample=allow_sample
    )
    if not passages:
        return DraftOutcome(verse_key, "no_passages")

    result = await llm.complete_json(
        system_prompt(language), user_prompt(verse_key, translation, passages)
    )
    totals.tokens_in += result.tokens_in
    totals.tokens_out += result.tokens_out
    try:
        draft = Draft.model_validate(parse_json(result.text))
    except (ValueError, ValidationError) as e:
        log.warning("invalid draft for %s: %s", verse_key, e)
        outcome = DraftOutcome(
            verse_key, "invalid", CheckResult(False, [Issue("schema", str(e)[:300])])
        )
        totals.flagged += 1
        totals.outcomes.append(outcome)
        return outcome

    check = check_draft(draft, passages)
    status = "auto_checked" if check.passed else "draft_ai"
    is_sample = any(p.is_sample for p in passages)
    version = int(
        await db.scalar(
            text(
                "select coalesce(max(version), 0) + 1 from public.reflections where ayah_id = :a and language = :l"
            ),
            {"a": ayah_id, "l": language},
        )
        or 1
    )
    ids = await save_draft(
        db,
        draft,
        check,
        ayah_id=ayah_id,
        language=language,
        status=status,
        version=version,
        model_id=f"{result.model_id}|{PROMPT_VERSION}",
        is_sample=is_sample,
        passages=passages,
    )
    await db.commit()
    totals.drafted += 1
    totals.flagged += 0 if check.passed else 1
    outcome = DraftOutcome(verse_key, status, check, ids)
    totals.outcomes.append(outcome)
    return outcome


LAYERS: list[tuple[str, list[str]]] = [
    ("meaning", ["meaning_summary"]),
    ("context", ["context.scene", "context.occasion"]),
    ("lessons", ["lessons.0", "lessons.1", "lessons.2", "lessons.3"]),
    ("action", ["action"]),
    ("teach", ["teach_child"]),
]


async def save_draft(
    db: AsyncSession,
    draft: Draft,
    check: CheckResult,
    *,
    ayah_id: int,
    language: str,
    status: str,
    version: int,
    model_id: str,
    is_sample: bool,
    passages: list[Passage],
) -> list[int]:
    units = dict(draft.units())
    refs = {p.id: (p.ref or p.source_name) for p in passages}
    ids: list[int] = []
    for layer, sentence_ids in LAYERS:
        present = [sid for sid in sentence_ids if sid in units]
        body: dict[str, object] = {
            "sentences": [units[s] for s in present],
            "sentence_ids": present,
        }
        if layer == "context":
            c = draft.context
            body |= {
                "period": c.period,
                "place": c.place,
                "occasion": c.occasion,
                "occasion_grading": c.occasion_grading if c.occasion else None,
            }
        rid = int(
            await db.scalar(
                text("""insert into public.reflections
                          (ayah_id, language, layer, body_json, status, version, model_id, is_sample, auto_check)
                        values (:a, :l, :layer, cast(:body as jsonb), :st, :v, :m, :s, cast(:ck as jsonb))
                        returning id"""),
                {
                    "a": ayah_id,
                    "l": language,
                    "layer": layer,
                    "body": json.dumps(body, ensure_ascii=False),
                    "st": status,
                    "v": version,
                    "m": model_id,
                    "s": is_sample,
                    "ck": json.dumps(check.to_json()),
                },
            )
            or 0
        )
        ids.append(rid)
        for idx, sid in enumerate(present):
            for pid in dict.fromkeys(draft.cited(sid)):
                if pid in refs:
                    await db.execute(
                        text("""insert into public.citations (reflection_id, passage_id, sentence_index, display_ref)
                                values (:r, :p, :i, :d)"""),
                        {"r": rid, "p": pid, "i": idx, "d": refs[pid]},
                    )
    return ids


async def run(
    db: AsyncSession,
    llm: LLMClient,
    embedder: Embedder,
    verse_keys: list[str],
    *,
    language: str = "en",
    allow_sample: bool,
    force: bool = False,
) -> RunTotals:
    run_id = await db.scalar(
        text("insert into public.draft_runs (model_id) values (:m) returning id"),
        {"m": llm.model_id},
    )
    await db.commit()
    totals = RunTotals()
    for key in verse_keys:
        out = await draft_ayah(
            db,
            llm,
            embedder,
            verse_key=key,
            language=language,
            allow_sample=allow_sample,
            force=force,
            totals=totals,
        )
        if out.status in ("skipped", "no_passages"):
            totals.outcomes.append(out)
        log.info("%s → %s", key, out.status)
    await db.execute(
        text("""update public.draft_runs set finished_at = now(), ayahs_drafted = :d, ayahs_flagged = :f,
                tokens_in = :ti, tokens_out = :to where id = :id"""),
        {
            "d": totals.drafted,
            "f": totals.flagged,
            "ti": totals.tokens_in,
            "to": totals.tokens_out,
            "id": run_id,
        },
    )
    await db.commit()
    return totals
