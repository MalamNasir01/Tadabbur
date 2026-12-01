"""Passage retrieval with pgvector. Only passages whose source is licensed (or SAMPLE passages in
development) are ever retrieved, and only those covering the ayah in question."""

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .llm import Embedder
from .schema import Passage

_ALLOWED = """(s.licence_status in ('licensed', 'public_domain')
               or (:allow_sample and s.name like 'SAMPLE%'))"""


def _vec(v: list[float]) -> str:
    return "[" + ",".join(f"{x:.6f}" for x in v) + "]"


async def retrieve(
    db: AsyncSession,
    embedder: Embedder,
    ayah_id: int,
    query: str,
    *,
    allow_sample: bool,
    k: int = 8,
) -> list[Passage]:
    [qv] = await embedder.embed([query], "query")
    rows = await db.execute(
        text(
            f"""select p.id, s.type, s.name, p.text, p.grading, p.ref
                from public.passages p join public.sources s on s.id = p.source_id
                where p.ayah_start_id <= :aid and p.ayah_end_id >= :aid and {_ALLOWED}
                order by p.embedding operator(extensions.<=>) cast(:qv as extensions.halfvec) nulls last, p.id
                limit :k"""
        ),
        {"aid": ayah_id, "qv": _vec(qv), "k": k, "allow_sample": allow_sample},
    )
    return [
        Passage(id=r[0], source_type=r[1], source_name=r[2], text=r[3], grading=r[4], ref=r[5])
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
