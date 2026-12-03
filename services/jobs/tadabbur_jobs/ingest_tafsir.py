"""ingest_tafsir: licensed / public-domain tafsir → passages (for retrieval and AI drafting).

Sources (product owner's decision, DECISIONS #53):
  house-of-islam  Classical Arabic tafsir downloaded from House of Islam (free with credit).
                  Only public-domain works (authors long deceased), e.g. al-Baghawi (d. 1122).
  qf              Quran Foundation Content API tafsir (licensed through QF), e.g. Ibn Kathir
                  (abridged, English). Needs QF credentials in services/jobs/.env.

Each source row records its licence; the licence guard refuses anything not licensed or public
domain. Idempotent: re-running replaces that source's passages for the ayahs it covers.

    python -m tadabbur_jobs ingest_tafsir house-of-islam --edition ar-tafsir-al-baghawi
    python -m tadabbur_jobs ingest_tafsir qf --resource-id 169
"""

import argparse
import asyncio
import json
import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from .ingest_quran import FULL_SURAHS, PARTIAL, in_scope
from .licensing import require_licensed

ROOT = Path(__file__).resolve().parents[3]
HOI_DIR = ROOT / "data" / "sources" / "house-of-islam"
MAX_CHARS = 1200  # chunk size: keeps prompts small and retrieval precise

# Public-domain classical works we accept from House of Islam (author death year).
HOI_EDITIONS: dict[str, dict[str, str]] = {
    "ar-tafsir-al-baghawi": {
        "name": "Tafsir al-Baghawi (Ma'alim al-Tanzil)",
        "lang": "ar",
        "author_died": "1122",
    },
    "ar-tafsir-ibn-kathir": {
        "name": "Tafsir Ibn Kathir (Arabic)",
        "lang": "ar",
        "author_died": "1373",
    },
    "ar-tafsir-al-tabari": {
        "name": "Tafsir al-Tabari (Jami' al-Bayan)",
        "lang": "ar",
        "author_died": "923",
    },
}
QF_TAFSIRS: dict[int, dict[str, str]] = {
    169: {"name": "Tafsir Ibn Kathir (Abridged)", "lang": "en"},
    168: {"name": "Ma'arif al-Qur'an", "lang": "en"},
}


@dataclass
class Chunk:
    surah: int
    ayah: int
    text: str
    part: int


def clean(html: str) -> str:
    t = re.sub(r"<[^>]+>", " ", html)
    return re.sub(r"\s{2,}", " ", t).strip()


def chunks(surah: int, ayah: int, body: str) -> list[Chunk]:
    """Split at sentence ends (., ؟, !) into pieces of at most MAX_CHARS; never mid-word."""
    body = clean(body)
    if not body:
        return []
    parts, cur = [], ""
    for sent in re.split(r"(?<=[.؟!])\s+", body):
        if len(cur) + len(sent) + 1 > MAX_CHARS and cur:
            parts.append(cur.strip())
            cur = ""
        while len(sent) > MAX_CHARS:  # one very long sentence: cut at the last space
            cut = sent.rfind(" ", 0, MAX_CHARS)
            cut = cut if cut > 0 else MAX_CHARS
            parts.append(sent[:cut].strip())
            sent = sent[cut:]
        cur += " " + sent
    if cur.strip():
        parts.append(cur.strip())
    return [Chunk(surah, ayah, p, i + 1) for i, p in enumerate(parts)]


_ONLY: set[int] = set()  # --surahs: limit a run to these surahs (others are left untouched)


def scope_surahs() -> list[int]:
    allowed = sorted({*FULL_SURAHS, *PARTIAL})
    return [s for s in allowed if not _ONLY or s in _ONLY]


def load_house_of_islam(edition: str) -> list[Chunk]:
    folder = HOI_DIR / f"tafsir-{edition}"
    if not folder.exists():
        raise SystemExit(
            f"{folder} not found: download the edition from House of Islam into data/sources/"
        )
    out: list[Chunk] = []
    for s in scope_surahs():
        f = next(iter(folder.rglob(f"{s}.json")), None)
        if f is None:
            continue
        for a in json.loads(f.read_text(encoding="utf-8")).get("ayahs", []):
            if in_scope(int(a["surah"]), int(a["ayah"])):
                out.extend(chunks(int(a["surah"]), int(a["ayah"]), str(a.get("text", ""))))
    return out


def load_qf(resource_id: int) -> list[Chunk]:
    from .qf import QFClient

    qf = QFClient.from_env()
    out: list[Chunk] = []
    for s in scope_surahs():
        page = 1
        while True:
            data = qf.get(f"/tafsirs/{resource_id}/by_chapter/{s}", per_page=50, page=page)
            for t in data.get("tafsirs", []):
                ss, aa = (int(x) for x in str(t["verse_key"]).split(":"))
                if in_scope(ss, aa):
                    out.extend(chunks(ss, aa, str(t.get("text", ""))))
            nxt = (data.get("pagination") or {}).get("next_page")
            if not nxt:
                break
            page = int(nxt)
    return out


async def store(
    db: AsyncSession,
    *,
    name: str,
    lang: str,
    licence: str,
    attribution: str,
    url: str,
    ref_label: str,
    items: list[Chunk],
) -> int:
    require_licensed(name, licence)  # refuses pending/denied sources (§11.2)
    sid = await db.scalar(
        text("""insert into public.sources (type, name, licence_status, attribution_text, url)
                values ('tafsir', :n, :l, :a, :u)
                on conflict (name) do update set licence_status = excluded.licence_status,
                  attribution_text = excluded.attribution_text, url = excluded.url
                returning id"""),
        {"n": name, "l": licence, "a": attribution, "u": url},
    )
    rows = (await db.execute(text("select verse_key, id from public.ayahs"))).all()
    ayah_ids: dict[str, int] = {str(r[0]): int(r[1]) for r in rows}
    keys = sorted({f"{c.surah}:{c.ayah}" for c in items})
    await db.execute(
        text("""delete from public.passages p using public.ayahs a
                where p.source_id = :s and a.id = p.ayah_start_id and a.verse_key = any(:k)"""),
        {"s": sid, "k": keys},
    )
    n = 0
    for c in items:
        aid = ayah_ids.get(f"{c.surah}:{c.ayah}")
        if aid is None:
            continue
        await db.execute(
            text("""insert into public.passages (source_id, ayah_start_id, ayah_end_id, language, text, ref)
                    values (:s, :a, :a, :l, :t, :r)"""),
            {
                "s": sid,
                "a": aid,
                "l": lang,
                "t": c.text,
                "r": f"{ref_label} {c.surah}:{c.ayah}"
                + (f" (part {c.part})" if c.part > 1 else ""),
            },
        )
        n += 1
    await db.commit()
    return n


async def run(args: argparse.Namespace) -> int:
    if args.source == "house-of-islam":
        meta = HOI_EDITIONS.get(args.edition)
        if meta is None:
            raise SystemExit(
                f"{args.edition} is not on the public-domain list: {sorted(HOI_EDITIONS)}"
            )
        items = load_house_of_islam(args.edition)
        kw = {
            "name": meta["name"],
            "lang": meta["lang"],
            "licence": "public_domain",
            "attribution": f"{meta['name']}: classical work (public domain); digital text via House of Islam",
            "url": "https://houseofislam.com",
            "ref_label": meta["name"].split(" (")[0],
        }
    else:
        meta = QF_TAFSIRS.get(args.resource_id)
        if meta is None:
            raise SystemExit(f"unknown QF tafsir {args.resource_id}: {sorted(QF_TAFSIRS)}")
        items = load_qf(args.resource_id)
        kw = {
            "name": meta["name"],
            "lang": meta["lang"],
            "licence": "licensed",
            "attribution": f"{meta['name']}, via Quran Foundation",
            "url": "https://quran.foundation",
            "ref_label": meta["name"],
        }
    engine = create_async_engine(
        os.environ.get(
            "DATABASE_URL", "postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres"
        )
    )
    async with async_sessionmaker(engine)() as db:
        n = await store(db, items=items, **kw)
    await engine.dispose()
    print(
        f"ingest_tafsir: {kw['name']}: {n} passages for {len({(c.surah, c.ayah) for c in items})} ayahs",
        file=sys.stderr,
    )
    return 0


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(prog="ingest_tafsir")
    p.add_argument("source", choices=["house-of-islam", "qf"])
    p.add_argument("--edition", default="ar-tafsir-al-baghawi")
    p.add_argument("--resource-id", type=int, default=169)
    p.add_argument(
        "--surahs",
        help="comma-separated surah numbers; only these are (re)loaded, so existing passages "
        "and the citations that point at them elsewhere stay intact",
    )
    args = p.parse_args(argv)
    if args.surahs:
        _ONLY.update(int(x) for x in args.surahs.split(",") if x.strip())
    return asyncio.run(run(args))


def _env_from_file() -> None:
    """Load services/jobs/.env (git-ignored) without printing anything from it."""
    env = Path(__file__).resolve().parents[1] / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            m = re.match(r"^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$", line)
            if m and m.group(2) and not m.group(2).startswith("#"):
                os.environ.setdefault(m.group(1), m.group(2).split(" #")[0].strip())


_env_from_file()
_ = Any  # (typing helper)
