"""Scholar review API (§10, role: reviewer/editor). Workflow:
draft_ai / auto_checked → (edit → in_review) → approved → published, or → rejected.
Every change is kept in reflection_versions by a database trigger."""

import json
from datetime import datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .auth import User, require_role
from .db import session
from .settings import Settings, get_settings

router = APIRouter(prefix="/v1/admin", tags=["admin"])
DB = Annotated[AsyncSession, Depends(session)]
Reviewer = Annotated[User, Depends(require_role("reviewer", "editor"))]
Editor = Annotated[User, Depends(require_role("editor"))]

REVIEWABLE = ("draft_ai", "auto_checked", "in_review")


class QueueItem(BaseModel):
    verse_key: str
    surah_name: str
    language: str
    version: int
    status: str
    is_sample: bool
    issues: int
    model_id: str | None
    updated_at: datetime


class AdminPassageOut(BaseModel):
    id: int
    source_name: str
    source_type: str
    licence_status: str
    attribution: str
    ref: str | None
    grading: str | None
    text: str


class AdminSentenceOut(BaseModel):
    index: int
    text: str
    passage_ids: list[int]


class AdminLayerOut(BaseModel):
    id: int
    layer: str
    status: str
    sentences: list[AdminSentenceOut]
    extra: dict[str, Any]
    review_comment: str | None


class HistoryOut(BaseModel):
    reflection_id: int
    status: str
    changed_at: datetime


class DraftDetail(BaseModel):
    verse_key: str
    text_uthmani: str
    translation: str | None
    language: str
    version: int
    is_sample: bool
    model_id: str | None
    auto_check: dict[str, Any] | None
    layers: list[AdminLayerOut]
    passages: list[AdminPassageOut]
    history: list[HistoryOut]


class Decision(BaseModel):
    comment: str | None = Field(default=None, max_length=2000)


class Edit(BaseModel):
    sentences: list[str] = Field(min_length=1)
    comment: str | None = Field(default=None, max_length=2000)


@router.get("/review-queue")
async def review_queue(
    _: Reviewer,
    db: DB,
    status: str = "auto_checked,draft_ai,in_review,approved",
    surah: int | None = None,
) -> list[QueueItem]:
    """Cards to review in mushaf order (surah, then ayah); optionally one surah only."""
    wanted = [s for s in status.split(",") if s]
    rows = await db.execute(
        text("""select a.verse_key, su.name_simple, r.language, r.version, min(r.status) as status,
                       bool_or(r.is_sample), coalesce(max(jsonb_array_length(r.auto_check->'issues')), 0),
                       max(r.model_id), max(r.updated_at)
                from public.reflections r
                join public.ayahs a on a.id = r.ayah_id join public.surahs su on su.number = a.surah
                where r.status = any(:st) and coalesce(r.model_id, '') <> 'sample'
                  and (cast(:su as int) is null or a.surah = cast(:su as int))
                group by a.id, a.surah, a.ayah, a.verse_key, su.name_simple, r.language, r.version
                order by a.surah, a.ayah, r.version limit 7000"""),
        {"st": wanted, "su": surah},
    )
    return [
        QueueItem(
            verse_key=r[0],
            surah_name=r[1],
            language=r[2],
            version=r[3],
            status=r[4],
            is_sample=r[5],
            issues=r[6],
            model_id=r[7],
            updated_at=r[8],
        )
        for r in rows.all()
    ]


@router.get("/drafts/{verse_key}/{version}")
async def draft_detail(
    _: Reviewer, db: DB, verse_key: str, version: int, lang: str = "en"
) -> DraftDetail:
    ayah = (
        await db.execute(
            text("""select a.id, a.text_uthmani, (select t.text from public.translations t
                    where t.ayah_id = a.id and t.language = 'en' order by t.resource_id limit 1)
                    from public.ayahs a where a.verse_key = :k"""),
            {"k": verse_key},
        )
    ).first()
    if ayah is None:
        raise HTTPException(404, "ayah not found")
    refl = (
        await db.execute(
            text("""select id, layer, status, body_json, review_comment, is_sample, model_id, auto_check
                    from public.reflections where ayah_id = :a and language = :l and version = :v
                    order by array_position(array['meaning','context','lessons','action','teach'], layer)"""),
            {"a": ayah[0], "l": lang, "v": version},
        )
    ).all()
    if not refl:
        raise HTTPException(404, "no draft with that version")
    ids = [r[0] for r in refl]
    cites = (
        await db.execute(
            text(
                "select reflection_id, sentence_index, passage_id from public.citations where reflection_id = any(:ids)"
            ),
            {"ids": ids},
        )
    ).all()
    by_sentence: dict[tuple[int, int], list[int]] = {}
    for rid, idx, pid in cites:
        by_sentence.setdefault((rid, idx), []).append(pid)
    layers = []
    for rid, layer, status, body, comment, *_rest in refl:
        extra = {k: v for k, v in body.items() if k not in ("sentences", "sentence_ids")}
        layers.append(
            AdminLayerOut(
                id=rid,
                layer=layer,
                status=status,
                review_comment=comment,
                extra=extra,
                sentences=[
                    AdminSentenceOut(index=i, text=t, passage_ids=by_sentence.get((rid, i), []))
                    for i, t in enumerate(body.get("sentences", []))
                ],
            )
        )
    pids = sorted({pid for *_, pid in cites})
    passages = (
        await db.execute(
            text("""select p.id, s.name, s.type, s.licence_status, s.attribution_text, p.ref, p.grading, p.text
                    from public.passages p join public.sources s on s.id = p.source_id where p.id = any(:ids)"""),
            {"ids": pids},
        )
    ).all()
    history = (
        await db.execute(
            text("""select reflection_id, status, changed_at from public.reflection_versions
                    where reflection_id = any(:ids) order by changed_at"""),
            {"ids": ids},
        )
    ).all()
    return DraftDetail(
        verse_key=verse_key,
        text_uthmani=ayah[1],
        translation=ayah[2],
        language=lang,
        version=version,
        is_sample=any(r[5] for r in refl),
        model_id=refl[0][6],
        auto_check=refl[0][7],
        layers=layers,
        passages=[
            AdminPassageOut(
                id=p[0],
                source_name=p[1],
                source_type=p[2],
                licence_status=p[3],
                attribution=p[4],
                ref=p[5],
                grading=p[6],
                text=p[7],
            )
            for p in passages
        ],
        history=[HistoryOut(reflection_id=h[0], status=h[1], changed_at=h[2]) for h in history],
    )


async def _layer(db: AsyncSession, rid: int) -> Any:
    row = (
        await db.execute(
            text(
                "select id, status, ayah_id, language, layer, body_json, is_sample, auto_check from public.reflections where id = :id"
            ),
            {"id": rid},
        )
    ).first()
    if row is None:
        raise HTTPException(404, "reflection not found")
    return row


async def _set(db: AsyncSession, rid: int, status: str, user: User, comment: str | None) -> None:
    await db.execute(
        text("""update public.reflections set status = :st, reviewed_by = :u, reviewed_at = now(),
                review_comment = coalesce(:c, review_comment) where id = :id"""),
        {"st": status, "u": user.id, "c": comment, "id": rid},
    )


@router.post("/reflections/{rid}/approve")
async def approve(rid: int, body: Decision, user: Reviewer, db: DB) -> dict[str, str]:
    row = await _layer(db, rid)
    if row.status not in REVIEWABLE:
        raise HTTPException(409, f"cannot approve a '{row.status}' reflection")
    if row.status == "draft_ai" and not (body.comment or "").strip():
        raise HTTPException(
            422, "this draft failed automatic checks: add a comment explaining the approval"
        )
    await _set(db, rid, "approved", user, body.comment)
    await db.commit()
    return {"status": "approved"}


@router.post("/reflections/{rid}/reject")
async def reject(rid: int, body: Decision, user: Reviewer, db: DB) -> dict[str, str]:
    row = await _layer(db, rid)
    if row.status == "published":
        raise HTTPException(409, "unpublish by publishing a newer version")
    if not (body.comment or "").strip():
        raise HTTPException(422, "a rejection needs a comment")
    await _set(db, rid, "rejected", user, body.comment)
    await db.commit()
    return {"status": "rejected"}


@router.post("/reflections/{rid}/edit")
async def edit(rid: int, body: Edit, user: Reviewer, db: DB) -> dict[str, str]:
    row = await _layer(db, rid)
    if row.status not in (*REVIEWABLE, "approved"):
        raise HTTPException(409, f"cannot edit a '{row.status}' reflection")
    current = row.body_json.get("sentences", [])
    if len(body.sentences) != len(current):
        # Sentence i keeps citation i, so new uncited sentences can't slip in (§15).
        raise HTTPException(422, f"keep {len(current)} sentences; each keeps its citations")
    new_body = {**row.body_json, "sentences": [s.strip() for s in body.sentences]}
    await db.execute(
        text("""update public.reflections set body_json = cast(:b as jsonb), status = 'in_review',
                reviewed_by = :u, reviewed_at = now(), review_comment = coalesce(:c, review_comment) where id = :id"""),
        {"b": json.dumps(new_body, ensure_ascii=False), "u": user.id, "c": body.comment, "id": rid},
    )
    await db.commit()
    return {"status": "in_review"}


@router.post("/reflections/{rid}/publish")
async def publish(
    rid: int, user: Editor, db: DB, s: Annotated[Settings, Depends(get_settings)]
) -> dict[str, str]:
    row = await _layer(db, rid)
    if row.status != "approved":
        raise HTTPException(409, "only approved reflections can be published")
    if row.is_sample and not s.mock_mode:
        raise HTTPException(409, "SAMPLE content can never be published outside mock mode")
    # The previous published version of this layer steps back to 'approved' (kept in history).
    await db.execute(
        text("""update public.reflections set status = 'approved'
                where ayah_id = :a and language = :l and layer = :layer and status = 'published'"""),
        {"a": row.ayah_id, "l": row.language, "layer": row.layer},
    )
    await _set(db, rid, "published", user, None)
    if row.layer == "action" and row.body_json.get("sentences"):
        await db.execute(
            text(
                "update public.actions set status = 'draft' where ayah_id = :a and language = :l and status = 'published'"
            ),
            {"a": row.ayah_id, "l": row.language},
        )
        await db.execute(
            text(
                "insert into public.actions (ayah_id, language, text, status) values (:a, :l, :t, 'published')"
            ),
            {"a": row.ayah_id, "l": row.language, "t": row.body_json["sentences"][0]},
        )
    await db.commit()
    return {"status": "published"}


CardAction = Literal["approve", "reject", "publish"]


@router.post("/cards/{verse_key}/{version}/{action}")
async def card_action(
    verse_key: str,
    version: int,
    action: CardAction,
    body: Decision,
    user: Reviewer,
    db: DB,
    s: Annotated[Settings, Depends(get_settings)],
    lang: str = "en",
) -> dict[str, object]:
    """Apply one decision to every layer of a card version."""
    ids = (
        await db.scalars(
            text("""select r.id from public.reflections r join public.ayahs a on a.id = r.ayah_id
                    where a.verse_key = :k and r.version = :v and r.language = :l
                      and r.status not in ('rejected', 'published') order by r.id"""),
            {"k": verse_key, "v": version, "l": lang},
        )
    ).all()
    if not ids:
        raise HTTPException(404, "nothing to act on for that card version")
    for rid in ids:
        if action == "approve":
            await approve(rid, body, user, db)
        elif action == "reject":
            await reject(rid, body, user, db)
        else:
            if "editor" not in user.roles:
                raise HTTPException(403, "editor role required to publish")
            await publish(rid, user, db, s)
    return {"status": action, "layers": len(ids)}


class ReportOut(BaseModel):
    id: str
    reflection_id: int | None
    verse_key: str | None
    version: int | None
    layer: str | None
    reason: str
    details: str | None
    status: str
    created_at: datetime


@router.get("/reports")
async def reports(_: Reviewer, db: DB, status: str = "open,reviewing") -> list[ReportOut]:
    """User reports on reflections (§12.5.4 "Report an issue"), newest first, with the ayah so a
    reviewer can open the card. No reporter identity is shown (data minimisation, §5.4)."""
    wanted = [x for x in status.split(",") if x in ("open", "reviewing", "closed")]
    rows = await db.execute(
        text(
            """select cr.id, cr.reflection_id, a.verse_key, r.version, r.layer, cr.reason,
                      cr.details, cr.status, cr.created_at
               from public.content_reports cr
               left join public.reflections r on r.id = cr.reflection_id
               left join public.ayahs a on a.id = r.ayah_id
               where cr.status = any(:s)
               order by cr.created_at desc limit 200"""
        ),
        {"s": wanted or ["open", "reviewing"]},
    )
    return [
        ReportOut(
            id=str(r[0]),
            reflection_id=r[1],
            verse_key=r[2],
            version=r[3],
            layer=r[4],
            reason=r[5],
            details=r[6],
            status=r[7],
            created_at=r[8],
        )
        for r in rows.all()
    ]


class ReportStatus(BaseModel):
    status: Literal["open", "reviewing", "closed"]


@router.post("/reports/{report_id}/status")
async def set_report_status(
    report_id: UUID, body: ReportStatus, _: Reviewer, db: DB
) -> dict[str, str]:
    done = await db.scalar(
        text("update public.content_reports set status = :s where id = :i returning id"),
        {"s": body.status, "i": report_id},
    )
    if done is None:
        raise HTTPException(404, "report not found")
    await db.commit()
    return {"status": body.status}


class AskLogOut(BaseModel):
    verse_key: str | None
    question_redacted: str | None
    answered: bool
    refused_reason: str | None
    created_at: datetime


@router.get("/ask-logs")
async def ask_logs(_: Reviewer, db: DB) -> list[AskLogOut]:
    rows = await db.execute(
        text("""select a.verse_key, l.question_redacted, l.answered, l.refused_reason, l.created_at
                from public.ask_logs l left join public.ayahs a on a.id = l.ayah_id
                order by l.created_at desc limit 200""")
    )
    return [
        AskLogOut(
            verse_key=r[0],
            question_redacted=r[1],
            answered=r[2],
            refused_reason=r[3],
            created_at=r[4],
        )
        for r in rows.all()
    ]
