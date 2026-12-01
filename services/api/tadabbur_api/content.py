"""Public content queries. Every reflection query filters on status = 'published' here, as well
as in RLS (§5.2: enforced in the API layer *and* the database)."""

import hashlib
import re
from collections import defaultdict
from datetime import date

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from tadabbur_quran_text import normalise

from .models import (
    Action,
    Ayah,
    Citation,
    Passage,
    Reflection,
    Source,
    Surah,
    Translation,
    Video,
    Word,
)
from .schemas import (
    NO_OCCASION,
    ActionOut,
    AyahOut,
    CardOut,
    CitationOut,
    ContextLayerOut,
    LayerOut,
    SearchHit,
    SentenceOut,
    SurahOut,
    TranslationOut,
    VideoOut,
    WordOut,
)

PUBLISHED = "published"
_ARABIC = re.compile(r"[؀-ۿ]")


async def list_surahs(db: AsyncSession) -> list[SurahOut]:
    counts = dict((await db.execute(select(Ayah.surah, func.count()).group_by(Ayah.surah))).all())
    rows = (await db.scalars(select(Surah).order_by(Surah.number))).all()
    return [_surah_out(s, counts.get(s.number, 0)) for s in rows]


def _surah_out(s: Surah, available: int) -> SurahOut:
    return SurahOut(
        number=s.number,
        name_arabic=s.name_arabic,
        name_simple=s.name_simple,
        name_translated=s.name_translated,
        revelation_place=s.revelation_place,
        ayah_count=s.ayah_count,
        bismillah_pre=s.bismillah_pre,
        available_ayahs=available,
    )


async def get_surah(db: AsyncSession, number: int) -> SurahOut | None:
    s = await db.get(Surah, number)
    if s is None:
        return None
    n = await db.scalar(select(func.count()).select_from(Ayah).where(Ayah.surah == number))
    return _surah_out(s, n or 0)


async def ayahs_where(
    db: AsyncSession, *conds: object, languages: list[str], words: bool = False
) -> list[AyahOut]:
    rows = (await db.scalars(select(Ayah).where(*conds).order_by(Ayah.id))).all()  # type: ignore[arg-type]
    ids = [a.id for a in rows]
    if not ids:
        return []
    trs: dict[int, list[TranslationOut]] = defaultdict(list)
    for t in (
        await db.scalars(
            select(Translation)
            .where(Translation.ayah_id.in_(ids), Translation.language.in_(languages))
            .order_by(Translation.language)
        )
    ).all():
        trs[t.ayah_id].append(
            TranslationOut(
                language=t.language,
                resource_id=t.resource_id,
                source_name=t.source_name,
                text=t.text,
            )
        )
    wds: dict[int, list[WordOut]] = defaultdict(list)
    if words:
        for w in (
            await db.scalars(select(Word).where(Word.ayah_id.in_(ids)).order_by(Word.position))
        ).all():
            wds[w.ayah_id].append(
                WordOut(
                    position=w.position,
                    text_uthmani=w.text_uthmani,
                    transliteration=w.transliteration,
                    translation_en=w.translation_en,
                    audio_url=w.audio_url,
                )
            )
    with_card = set(
        (
            await db.scalars(
                select(Reflection.ayah_id).where(
                    Reflection.ayah_id.in_(ids), Reflection.status == PUBLISHED
                )
            )
        ).all()
    )
    return [
        AyahOut(
            verse_key=a.verse_key,
            surah=a.surah,
            ayah=a.ayah,
            text_uthmani=a.text_uthmani,
            juz=a.juz,
            page=a.page,
            translations=trs[a.id],
            words=wds[a.id] if words else None,
            has_card=a.id in with_card,
        )
        for a in rows
    ]


async def get_card(db: AsyncSession, verse_key: str, lang: str) -> CardOut | None:
    ayah = await db.scalar(select(Ayah).where(Ayah.verse_key == verse_key))
    if ayah is None:
        return None
    return (await cards_for(db, [ayah], lang)).get(ayah.id)


async def cards_for(db: AsyncSession, ayahs: list[Ayah], lang: str) -> dict[int, CardOut]:
    ids = [a.id for a in ayahs]
    keys = {a.id: a.verse_key for a in ayahs}
    refl = (
        await db.scalars(
            select(Reflection).where(
                Reflection.ayah_id.in_(ids),
                Reflection.language == lang,
                Reflection.status == PUBLISHED,  # never anything else (§5.2)
            )
        )
    ).all()
    if not refl:
        return {}
    cites: dict[int, dict[int, list[CitationOut]]] = defaultdict(lambda: defaultdict(list))
    q = (
        select(Citation, Passage, Source)
        .join(Passage, Passage.id == Citation.passage_id)
        .join(Source, Source.id == Passage.source_id)
        .where(Citation.reflection_id.in_([r.id for r in refl]))
        .order_by(Citation.id)
    )
    for c, p, s in (await db.execute(q)).all():
        cites[c.reflection_id][c.sentence_index].append(
            CitationOut(
                display_ref=c.display_ref,
                source_name=s.name,
                attribution=s.attribution_text,
                grading=p.grading,  # type: ignore[arg-type]  # copied from the source, never invented
            )
        )
    actions = {
        a.ayah_id: a
        for a in (
            await db.scalars(
                select(Action).where(
                    Action.ayah_id.in_(ids), Action.language == lang, Action.status == PUBLISHED
                )
            )
        ).all()
    }
    videos: dict[int, list[VideoOut]] = defaultdict(list)
    for v in (
        await db.scalars(
            select(Video).where(Video.permission_status == "granted", Video.ayah_start_id.in_(ids))
        )
    ).all():
        videos[v.ayah_start_id].append(
            VideoOut(
                youtube_id=v.youtube_id, title=v.title, start_sec=v.start_sec, end_sec=v.end_sec
            )
        )

    by_ayah: dict[int, dict[str, Reflection]] = defaultdict(dict)
    for r in refl:
        current = by_ayah[r.ayah_id].get(r.layer)
        if current is None or r.version > current.version:
            by_ayah[r.ayah_id][r.layer] = r

    out: dict[int, CardOut] = {}
    for ayah_id, layers in by_ayah.items():

        def layer(name: str, layers: dict[str, Reflection] = layers) -> LayerOut | None:
            r = layers.get(name)
            if r is None:
                return None
            return LayerOut(id=r.id, sentences=_sentences(r, cites[r.id]))

        ctx = layers.get("context")
        context = None
        if ctx is not None:
            occasion = ctx.body_json.get("occasion")
            context = ContextLayerOut(
                id=ctx.id,
                sentences=_sentences(ctx, cites[ctx.id]),
                period=ctx.body_json.get("period"),
                place=ctx.body_json.get("place"),
                occasion=occasion,
                occasion_grading=ctx.body_json.get("occasion_grading") if occasion else None,
                no_occasion_message=None if occasion else NO_OCCASION,
            )
        act = actions.get(ayah_id)
        out[ayah_id] = CardOut(
            verse_key=keys[ayah_id],
            language=lang,
            is_sample=any(r.is_sample for r in layers.values()),
            meaning=layer("meaning"),
            context=context,
            lessons=layer("lessons"),
            action=layer("action"),
            teach=layer("teach"),
            commit_action=ActionOut(id=act.id, text=act.text) if act else None,
            videos=videos[ayah_id],
        )
    return out


def _sentences(r: Reflection, cites: dict[int, list[CitationOut]]) -> list[SentenceOut]:
    texts: list[str] = list(r.body_json.get("sentences", []))
    # A sentence with no citation is never shown (§15: every visible sentence has a source).
    return [SentenceOut(text=t, citations=cites[i]) for i, t in enumerate(texts) if cites.get(i)]


async def daily_ayah_key(db: AsyncSession, lang: str, today: date) -> str | None:
    """Same ayah for everyone on a given day; prefers ayahs with a published card."""
    keys = (
        await db.scalars(
            select(Ayah.verse_key)
            .join(Reflection, Reflection.ayah_id == Ayah.id)
            .where(Reflection.status == PUBLISHED, Reflection.language == lang)
            .distinct()
            .order_by(Ayah.verse_key)
        )
    ).all()
    if not keys:
        keys = (await db.scalars(select(Ayah.verse_key).order_by(Ayah.id))).all()
    if not keys:
        return None
    h = int(hashlib.sha256(today.isoformat().encode()).hexdigest(), 16)
    return keys[h % len(keys)]


async def search(
    db: AsyncSession, q: str, languages: list[str], limit: int = 20
) -> list[SearchHit]:
    q = q.strip()
    if len(q) < 2:
        return []
    if _ARABIC.search(q):
        needle = normalise(q, strip_tashkeel=True)
        rows = (
            await db.scalars(
                select(Ayah).where(Ayah.text_search.ilike(f"%{_escape(needle)}%")).limit(limit)
            )
        ).all()
        return [
            SearchHit(
                verse_key=a.verse_key,
                text_uthmani=a.text_uthmani,
                snippet=a.text_uthmani,
                match="arabic",
            )
            for a in rows
        ]
    pairs = (
        await db.execute(
            select(Ayah, Translation)
            .join(Translation, Translation.ayah_id == Ayah.id)
            .where(
                Translation.language.in_(languages),
                or_(Translation.text.ilike(f"%{_escape(q)}%")),
            )
            .order_by(Ayah.id)
            .limit(limit)
        )
    ).all()
    return [
        SearchHit(
            verse_key=a.verse_key, text_uthmani=a.text_uthmani, snippet=t.text, match="translation"
        )
        for a, t in pairs
    ]


def _escape(s: str) -> str:
    return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
