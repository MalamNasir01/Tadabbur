"""ingest_quran: launch-scope Quran text, words and translations → JSON fixture + seed SQL.

Sources (CLAUDE.md §11.2):
- ``public``: the open Quran.com v4 API (no key). Development and CI only, until Quran
  Foundation credentials arrive (OPEN_ITEMS #9). Same data family as QF.
- ``qf``: Quran Foundation Content API with OAuth2 client credentials. Production.

Quran text is copied exactly as served: never edited, trimmed or re-encoded. Translations
only have HTML footnote markers removed. The output is git-ignored, because the
translations are copyrighted and the repository is public (DECISIONS #15).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

import httpx
from tadabbur_quran_text import normalise

# Launch scope (CONFIG.md A): whole surahs, plus partial ranges.
# Launch scope (CLAUDE.md §4 A5) plus the first expansion, approved 2026-12-02 (DECISIONS #63):
# Luqman, As-Sajdah, Ad-Dukhan, Al-Hujurat, Ar-Rahman, Al-Waqi'ah, Al-Hashr, Al-Jumu'ah,
# Al-Muzzammil, Al-Insan.
EXPANSION_1: tuple[int, ...] = (31, 32, 44, 49, 55, 56, 59, 62, 73, 76)
# The whole Quran, owner's decision 2026-12-04 (DECISIONS #73): all 114 surahs, 6,236 ayahs
# (Hafs 'an 'Asim count). Text and translations only; Tadabbur Cards still grow in reviewed
# stages, so most ayahs show "no card yet" with Ask available.
FULL_SURAHS: tuple[int, ...] = tuple(range(1, 115))
PARTIAL: dict[int, tuple[int, int]] = {}

# Development defaults (CONFIG.md A7, to be confirmed by the product owner).
TRANSLATIONS: dict[int, tuple[str, str]] = {
    20: ("en", "Saheeh International"),
    32: ("ha", "Abubakar Mahmud Gumi"),
}

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_JSON = ROOT / ".cache" / "quran" / "launch_scope.json"
DEFAULT_SQL = ROOT / "supabase" / "seed" / "10_quran_sample.sql"

_TAG = re.compile(r"<sup[^>]*>.*?</sup>|<[^>]+>", re.DOTALL)


def clean_translation(text: str) -> str:
    """Remove footnote markers and HTML tags. The words themselves are untouched."""
    return re.sub(r"\s{2,}", " ", _TAG.sub("", text)).strip()


class QuranSource(Protocol):
    def chapters(self) -> list[dict[str, Any]]: ...
    def verses(self, chapter: int) -> list[dict[str, Any]]: ...


@dataclass
class QuranComPublicSource:
    base_url: str = "https://api.quran.com/api/v4"
    pause_s: float = 0.25  # stay well inside the public rate limit

    def __post_init__(self) -> None:
        self._http = httpx.Client(
            base_url=self.base_url, timeout=30, headers={"User-Agent": "tadabbur-ingest/0.1"}
        )

    def _get(self, path: str, **params: Any) -> dict[str, Any]:
        for attempt in range(4):
            r = self._http.get(path, params=params)
            if r.status_code == 429 or r.status_code >= 500:
                time.sleep(2**attempt)
                continue
            r.raise_for_status()
            time.sleep(self.pause_s)
            data: dict[str, Any] = r.json()
            return data
        r.raise_for_status()
        raise RuntimeError(f"giving up on {path}")

    def chapters(self) -> list[dict[str, Any]]:
        return list(self._get("/chapters")["chapters"])

    def verses(self, chapter: int) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        page = 1
        while True:
            data = self._get(
                f"/verses/by_chapter/{chapter}",
                words="true",
                translations=",".join(str(t) for t in TRANSLATIONS),
                fields="text_uthmani,text_imlaei",
                word_fields="text_uthmani",
                per_page=50,
                page=page,
            )
            out.extend(data["verses"])
            nxt = data["pagination"].get("next_page")
            if not nxt:
                return out
            page = int(nxt)


class QuranFoundationSource:
    """Quran Foundation Content API (OAuth2 client credentials). Needs QF_CLIENT_ID/SECRET."""

    def __init__(self, client_id: str, client_secret: str) -> None:
        if not client_id or not client_secret:
            raise RuntimeError("QF_CLIENT_ID and QF_CLIENT_SECRET are required (OPEN_ITEMS #9)")
        raise NotImplementedError("Wired up once QF credentials are issued (OPEN_ITEMS #9)")

    def chapters(self) -> list[dict[str, Any]]:  # pragma: no cover
        raise NotImplementedError

    def verses(self, chapter: int) -> list[dict[str, Any]]:  # pragma: no cover
        raise NotImplementedError


def in_scope(chapter: int, verse_number: int) -> bool:
    if chapter in FULL_SURAHS:
        return True
    rng = PARTIAL.get(chapter)
    return rng is not None and rng[0] <= verse_number <= rng[1]


def build_fixture(src: QuranSource) -> dict[str, Any]:
    chapters = src.chapters()
    surahs = [
        {
            "number": c["id"],
            "name_arabic": c["name_arabic"],
            "name_simple": c["name_simple"],
            "name_translated": c["translated_name"]["name"],
            "revelation_place": c["revelation_place"],
            "ayah_count": c["verses_count"],
            "bismillah_pre": c["bismillah_pre"],
        }
        for c in chapters
    ]
    ayahs: list[dict[str, Any]] = []
    for chapter in sorted({*FULL_SURAHS, *PARTIAL}):
        place = next(s["revelation_place"] for s in surahs if s["number"] == chapter)
        for v in src.verses(chapter):
            if not in_scope(chapter, v["verse_number"]):
                continue
            ayahs.append(
                {
                    "id": v["id"],
                    "surah": chapter,
                    "ayah": v["verse_number"],
                    "verse_key": v["verse_key"],
                    "text_uthmani": v["text_uthmani"],
                    "text_imlaei": v["text_imlaei"],
                    "juz": v["juz_number"],
                    "hizb": v["hizb_number"],
                    "page": v["page_number"],
                    "revelation_place": place,
                    "words": [
                        {
                            "id": w["id"],
                            "position": w["position"],
                            "text_uthmani": w["text_uthmani"],
                            "transliteration": (w.get("transliteration") or {}).get("text"),
                            "translation_en": (w.get("translation") or {}).get("text"),
                            "audio_url": w.get("audio_url"),
                        }
                        for w in v["words"]
                        if w.get("char_type_name") == "word"
                    ],
                    "translations": [
                        {
                            "resource_id": t["resource_id"],
                            "language": TRANSLATIONS[t["resource_id"]][0],
                            "source_name": TRANSLATIONS[t["resource_id"]][1],
                            "text": clean_translation(t["text"]),
                        }
                        for t in v.get("translations", [])
                        if t["resource_id"] in TRANSLATIONS
                    ],
                }
            )
    return {"surahs": surahs, "ayahs": ayahs}


def q(value: object) -> str:
    """SQL literal."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def _rows(values: Iterable[Iterable[object]]) -> str:
    return ",\n".join("(" + ", ".join(q(v) for v in row) + ")" for row in values)


def to_sql(fx: dict[str, Any]) -> str:
    ayahs = fx["ayahs"]
    words = [(a, w) for a in ayahs for w in a["words"]]
    trans = [(a, t) for a in ayahs for t in a["translations"]]
    parts = [
        "-- GENERATED by `pnpm seed:fetch` (services/jobs ingest_quran). Do not edit or commit.",
        "-- Quran data provided by Quran Foundation (Quran.com API). Translations are",
        "-- copyrighted by their translators/publishers and used here for local development.",
        "insert into public.surahs (number, name_arabic, name_simple, name_translated,"
        " revelation_place, ayah_count, bismillah_pre) values",
        _rows(
            (
                s["number"],
                s["name_arabic"],
                s["name_simple"],
                s["name_translated"],
                s["revelation_place"],
                s["ayah_count"],
                s["bismillah_pre"],
            )
            for s in fx["surahs"]
        )
        + "\non conflict (number) do nothing;",
        "insert into public.ayahs (id, surah, ayah, verse_key, text_uthmani, text_imlaei,"
        " text_search, juz, hizb, page, revelation_place) values",
        _rows(
            (
                a["id"],
                a["surah"],
                a["ayah"],
                a["verse_key"],
                a["text_uthmani"],
                a["text_imlaei"],
                normalise(a["text_imlaei"], strip_tashkeel=True),
                a["juz"],
                a["hizb"],
                a["page"],
                a["revelation_place"],
            )
            for a in ayahs
        )
        + "\non conflict (id) do nothing;",
        "insert into public.words (id, ayah_id, position, text_uthmani, text_normalised,"
        " transliteration, translation_en, audio_url) values",
        _rows(
            (
                w["id"],
                a["id"],
                w["position"],
                w["text_uthmani"],
                normalise(w["text_uthmani"], strip_tashkeel=True),
                w["transliteration"],
                w["translation_en"],
                w["audio_url"],
            )
            for a, w in words
        )
        + "\non conflict (id) do nothing;",
        "insert into public.translations (ayah_id, resource_id, language, text, source_name)"
        " values",
        _rows(
            (a["id"], t["resource_id"], t["language"], t["text"], t["source_name"])
            for a, t in trans
        )
        + "\non conflict (ayah_id, resource_id) do nothing;",
    ]
    return "\n".join(parts) + "\n"


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="ingest_quran")
    p.add_argument("--source", choices=["public", "qf", "cache"], default="cache")
    p.add_argument("--json", type=Path, default=DEFAULT_JSON)
    p.add_argument("--sql", type=Path, default=DEFAULT_SQL)
    args = p.parse_args(argv)

    if args.source == "cache" and args.json.exists():
        fx = json.loads(args.json.read_text(encoding="utf-8"))
    else:
        src: QuranSource = (
            QuranComPublicSource()
            if args.source in ("public", "cache")
            else QuranFoundationSource("", "")
        )
        fx = build_fixture(src)
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(json.dumps(fx, ensure_ascii=False), encoding="utf-8")

    args.sql.parent.mkdir(parents=True, exist_ok=True)
    args.sql.write_text(to_sql(fx), encoding="utf-8")
    n_words = sum(len(a["words"]) for a in fx["ayahs"])
    print(
        f"ingest_quran: {len(fx['surahs'])} surahs, {len(fx['ayahs'])} ayahs, {n_words} words"
        f" → {args.sql.relative_to(ROOT) if args.sql.is_relative_to(ROOT) else args.sql}",
        file=sys.stderr,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
