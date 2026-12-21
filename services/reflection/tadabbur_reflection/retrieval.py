"""Passage retrieval with pgvector. Only passages whose source is licensed (or SAMPLE passages in
development) are ever retrieved, and only those covering the ayah in question."""

import logging
import re

import httpx
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .llm import Embedder
from .schema import Passage

_ALLOWED = """(s.licence_status in ('licensed', 'public_domain')
               or (:allow_sample and s.name like 'SAMPLE%'))"""


# Words every question uses that say nothing about the topic (Postgres drops the usual ones).
_QUESTION_WORDS = {
    "quran",
    "say",
    "says",
    "tell",
    "mean",
    "means",
    "meaning",
    "ayah",
    "ayahs",
    "verse",
    "verses",
    "surah",
    "explain",
    "teach",
    "teaches",
    "learn",
}


def _any_words(q: str) -> str:
    """'What does the Quran say about patience?' -> 'what | does | patience' for to_tsquery,
    matching ayahs with ANY of the words (ranked by how well they match). Stop words drop out."""
    words = [w for w in re.findall(r"[a-z]{3,}", q.lower()) if w not in _QUESTION_WORDS]
    return " | ".join(list(dict.fromkeys(words))[:12])


def _vec(v: list[float]) -> str:
    return "[" + ",".join(f"{x:.6f}" for x in v) + "]"


log = logging.getLogger(__name__)


async def _query_vector(embedder: Embedder, query: str) -> str | None:
    """The question as a vector, or None when the embedding service is down (NVIDIA answered
    "DEGRADED function cannot be invoked" on 2026-12-21, DECISIONS #81). Questions then fall
    back to keyword search instead of failing: the answer checks are the same either way."""
    try:
        [qv] = await embedder.embed([query], "query")
    except httpx.HTTPError as e:
        log.warning("embedding unavailable, using keyword search: %s", e)
        return None
    return _vec(qv)


async def retrieve(
    db: AsyncSession,
    embedder: Embedder,
    ayah_id: int,
    query: str,
    *,
    allow_sample: bool,
    k: int = 8,
) -> list[Passage]:
    qv = await _query_vector(embedder, query)
    # Without a vector the ayah's passages keep their stored order (the ayah's own tafsir first).
    rows = await db.execute(
        text(
            f"""select p.id, s.type, s.name, p.text, p.grading, p.ref
                from public.passages p join public.sources s on s.id = p.source_id
                where p.ayah_start_id <= :aid and p.ayah_end_id >= :aid and {_ALLOWED}
                order by p.embedding operator(extensions.<=>) cast(:qv as extensions.halfvec) nulls last, p.id
                limit :k"""
        ),
        {"aid": ayah_id, "qv": qv, "k": k, "allow_sample": allow_sample},
    )
    return [
        Passage(id=r[0], source_type=r[1], source_name=r[2], text=r[3], grading=r[4], ref=r[5])
        for r in rows.all()
    ]


async def retrieve_quran(
    db: AsyncSession,
    embedder: Embedder,
    query: str,
    *,
    allow_sample: bool,
    k: int = 8,
) -> list[Passage]:
    """Passages from anywhere in the Quran for a general question (the Quran assistant).

    Two routes, merged: the closest passages by meaning (pgvector), and the ayahs whose English
    translation contains the question's words (full-text search), each with its closest passage.
    The second route catches plain topic questions ("patience", "parents") that the Arabic tafsir
    alone may not rank first. Every passage carries its ayah and English translation."""
    qv = await _query_vector(embedder, query)
    # Room for both routes: up to 3 ayahs found by their words, the rest by meaning. Without a
    # vector (embedding service down) the words route fills every place.
    params = {
        "qv": qv,
        "q": _any_words(query),
        "k": k,
        "km": max(1, k - 3) if qv else 0,
        "kw": 3 if qv else k,
        "allow_sample": allow_sample,
    }
    rows = await db.execute(
        text(
            f"""with by_meaning as (
                  select p.id from public.passages p join public.sources s on s.id = p.source_id
                  where p.embedding is not null and {_ALLOWED}
                  order by p.embedding operator(extensions.<=>) cast(:qv as extensions.halfvec)
                  limit :km
                ), by_words as (
                  select t.ayah_id from public.translations t
                  where t.language = 'en' and :q <> ''
                    and to_tsvector('english', t.text) @@ to_tsquery('english', :q)
                  order by ts_rank(to_tsvector('english', t.text),
                                   to_tsquery('english', :q)) desc, t.ayah_id
                  limit :kw
                ), word_passages as (
                  select (select p.id from public.passages p
                          join public.sources s on s.id = p.source_id
                          where p.ayah_start_id = w.ayah_id and {_ALLOWED}
                          order by p.embedding operator(extensions.<=>)
                                   cast(:qv as extensions.halfvec) nulls last, p.id
                          limit 1) as id
                  from by_words w
                ), picked as (
                  select id, 0 as route from by_meaning
                  union select id, 1 from word_passages where id is not null
                )
                select p.id, s.type, s.name, p.text, p.grading, p.ref, a.verse_key,
                       (select t.text from public.translations t
                        where t.ayah_id = a.id and t.language = 'en' order by t.resource_id limit 1)
                from (select id, min(route) as route from picked group by id) x
                join public.passages p on p.id = x.id
                join public.sources s on s.id = p.source_id
                join public.ayahs a on a.id = p.ayah_start_id
                order by x.route,
                         p.embedding operator(extensions.<=>) cast(:qv as extensions.halfvec)
                           nulls last, p.id
                limit :k"""
        ),
        params,
    )
    return [
        Passage(
            id=r[0],
            source_type=r[1],
            source_name=r[2],
            text=r[3],
            grading=r[4],
            ref=r[5],
            verse_key=r[6],
            translation=r[7],
        )
        for r in rows.all()
    ]


async def embed_missing(
    db: AsyncSession,
    embedder: Embedder,
    *,
    allow_sample: bool,
    batch: int = 32,
    limit: int | None = None,
    verse_keys: list[str] | None = None,
    reembed: bool = False,
) -> int:
    """Embed passages that have no vector yet (input_type=passage). Resumable.
    With `verse_keys`, only those ayahs' passages; `reembed` replaces existing vectors."""
    if verse_keys and reembed:
        await db.execute(
            text("""update public.passages p set embedding = null from public.ayahs a
                    where a.verse_key = any(:k) and p.ayah_start_id <= a.id and p.ayah_end_id >= a.id"""),
            {"k": verse_keys},
        )
    scope = (
        "and exists (select 1 from public.ayahs a where a.verse_key = any(:k)"
        " and p.ayah_start_id <= a.id and p.ayah_end_id >= a.id)"
        if verse_keys
        else ""
    )
    done = 0
    while limit is None or done < limit:
        size = batch if limit is None else min(batch, limit - done)
        rows = (
            await db.execute(
                text(
                    f"""select p.id, p.text from public.passages p
                        join public.sources s on s.id = p.source_id
                        where p.embedding is null and {_ALLOWED} {scope} order by p.id limit :n"""
                ),
                {"n": size, "allow_sample": allow_sample, "k": verse_keys or []},
            )
        ).all()
        if not rows:
            break
        vectors = await embedder.embed([r[1] for r in rows], "passage")
        for (pid, _), v in zip(rows, vectors, strict=True):
            await db.execute(
                text(
                    "update public.passages set embedding = cast(:v as extensions.halfvec) where id = :id"
                ),
                {"v": _vec(v), "id": pid},
            )
        await db.commit()
        done += len(rows)
    return done
