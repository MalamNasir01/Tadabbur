"""Batch jobs (Cloud Run Jobs in production):

python -m tadabbur_jobs embed_passages [--limit N]
python -m tadabbur_jobs draft_reflections --verse-keys 1:1,1:2 | --surah 112 [--limit N] [--force]
"""

import argparse
import asyncio
import logging
import sys

from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from . import drafting
from .llm import get_embedder, get_llm
from .retrieval import embed_missing
from .settings import Settings


async def _embed(s: Settings, limit: int | None, verse_keys: list[str] | None) -> int:
    engine = create_async_engine(s.database_url, pool_pre_ping=True)
    async with async_sessionmaker(engine)() as db:
        n = await embed_missing(
            db,
            get_embedder(s),
            allow_sample=s.allow_sample_sources,
            limit=limit,
            verse_keys=verse_keys,
            reembed=bool(verse_keys),
        )
    await engine.dispose()
    print(
        f"embed_passages: embedded {n} passages with {s.embed_model_id if not s.mock_mode else 'mock'}"
    )
    return 0


async def _draft(s: Settings, args: argparse.Namespace) -> int:
    engine = create_async_engine(s.database_url, pool_pre_ping=True)
    async with async_sessionmaker(engine, expire_on_commit=False)() as db:
        if args.verse_keys:
            keys = [k.strip() for k in args.verse_keys.split(",") if k.strip()]
        else:
            rows = await db.execute(
                text("select verse_key from public.ayahs where surah = :s order by id"),
                {"s": args.surah},
            )
            keys = [r[0] for r in rows.all()]
        keys = keys[: args.limit] if args.limit else keys
        totals = await drafting.run(
            db,
            get_llm(s, bulk=args.bulk),
            get_embedder(s),
            keys,
            allow_sample=s.allow_sample_sources,
            force=args.force,
        )
    await engine.dispose()
    for o in totals.outcomes:
        issues = ", ".join(i.code for i in o.check.issues) if o.check else ""
        print(f"  {o.verse_key:>8}  {o.status:<13} {issues}")
    print(
        f"draft_reflections: drafted {totals.drafted}, flagged {totals.flagged}, "
        f"tokens in/out {totals.tokens_in}/{totals.tokens_out}"
    )
    return 0


def main(argv: list[str]) -> int:
    logging.basicConfig(level=logging.WARNING)
    p = argparse.ArgumentParser(prog="tadabbur_jobs")
    sub = p.add_subparsers(dest="job", required=True)
    e = sub.add_parser("embed_passages")
    e.add_argument("--limit", type=int)
    e.add_argument("--verse-keys", help="only these ayahs; replaces their vectors")
    d = sub.add_parser("draft_reflections")
    g = d.add_mutually_exclusive_group(required=True)
    g.add_argument("--verse-keys")
    g.add_argument("--surah", type=int)
    d.add_argument("--limit", type=int)
    d.add_argument("--force", action="store_true")
    d.add_argument("--bulk", action="store_true", help="use the bulk (cheaper) model")
    args = p.parse_args(argv)
    s = Settings()
    s.assert_safe()
    if args.job == "embed_passages":
        keys = [k.strip() for k in args.verse_keys.split(",")] if args.verse_keys else None
        return asyncio.run(_embed(s, args.limit, keys))
    return asyncio.run(_draft(s, args))


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
