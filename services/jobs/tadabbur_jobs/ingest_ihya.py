"""ingest_ihya: al-Ghazali's Ihya' 'Ulum al-Din (Arabic) → passages linked to the ayahs it quotes.

Source (owner's decision, DECISIONS #83): the Arabic original. Al-Ghazali died in 1111, so the
work is in the public domain; the digital text is Arabic Wikisource (contributors' edits under
CC BY-SA 4.0, which allows use in a paid app with credit). Wikisource has 28 of the 40 books;
the rest are an open item. The English translation the owner first sent (Fazl-ul-Karim,
Darul-Ishaat) is copyrighted and is NOT used.

How passages are made:
1. Each Wikisource page (a book, or a chapter of one) is cleaned of wiki markup and split into
   paragraph-sized pieces (at most MAX_CHARS, never mid-word), keeping book › chapter › section.
2. Every quotation in a piece is checked against the whole Quran with the recite-to-find
   matcher (`QuranFinder`). A quotation counts as an ayah only when it matches closely, and
   more closely still when no "Allah ta'ala said" cue comes before it (hadith are quoted too).
3. A piece that quotes ayahs becomes one passage per ayah range it quotes, so retrieval for an
   ayah finds al-Ghazali's discussion of it. Pieces that quote no ayah are kept in the CSV only.

The Ihya has no hadith gradings in this text (al-Iraqi's takhrij is not included), and it is
known to contain weak narrations, so every passage is stored with grading "unknown" (the app
shows a "Grading unknown" badge; the drafting prompt already forbids inventing gradings).
Idempotent: re-running replaces this source's passages that nothing cites.

    python -m tadabbur_jobs ingest_ihya fetch          # download the Wikisource pages (cached)
    python -m tadabbur_jobs ingest_ihya csv            # write the CSV only (no database)
    python -m tadabbur_jobs ingest_ihya load           # CSV + passages into DATABASE_URL
    python -m tadabbur_jobs ingest_ihya load --edition en   # Fazl-ul-Karim's translation, Vol. I

The English translation (Darul-Ishaat) is used with the publisher's written permission
(DECISIONS #83, docs/licensing/ihya-darul-ishaat.md). Its scanned PDF is read with on-device
OCR into data/sources/darul-ishaat/ (git-ignored; never committed or redistributed).
"""

import argparse
import asyncio
import csv
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from tadabbur_quran_text import QuranFinder, tokenise

from .licensing import require_licensed

ROOT = Path(__file__).resolve().parents[3]
DATA_DIR = ROOT / "data" / "sources" / "wikisource" / "ihya"
CSV_PATH = ROOT / "data" / "sources" / "wikisource" / "ihya.csv"
TITLE = "إحياء علوم الدين"
SOURCE_NAME = "Ihya' 'Ulum al-Din (al-Ghazali)"
REF_LABEL = "Ihya' 'Ulum al-Din"
ATTRIBUTION = (
    "Abu Hamid al-Ghazali (d. 1111), Ihya' 'Ulum al-Din: classical work (public domain). "
    "Digital Arabic text: Arabic Wikisource contributors, CC BY-SA 4.0."
)
URL = "https://ar.wikisource.org/wiki/" + urllib.parse.quote(TITLE)
API = "https://ar.wikisource.org/w/api.php"
# Wikimedia asks automated clients for a descriptive User-Agent; a generic one, no personal data.
USER_AGENT = "TadabburContentLoader/0.1 (educational Quran app)"
EN_DIR = ROOT / "data" / "sources" / "darul-ishaat" / "ihya-en-vol1"
EN_CSV_PATH = ROOT / "data" / "sources" / "darul-ishaat" / "ihya-en-vol1.csv"
EN_SOURCE_NAME = "Revival of Religious Learnings (Ihya Ulum-id-Din), tr. Fazl-ul-Karim"
EN_REF_LABEL = "Ihya (tr. Fazl-ul-Karim), Vol. I"
EN_ATTRIBUTION = (
    "Imam Ghazzali's Ihya Ulum-id-Din, translated by Fazl-ul-Karim, Vol. I "
    "(Darul-Ishaat, Karachi). Used with the publisher's permission."
)
MAX_CHARS = 1200
MIN_QUOTE_WORDS = 3
SCORE_WITH_CUE = 0.75  # "قال تعالى ..." before the quotation
SCORE_WITHOUT_CUE = 0.9  # bare quotation: could be a hadith, so be stricter
_CUE = re.compile(r"(تعالى|عز وجل|سبحانه|جل جلاله|جل وعلا|قوله|كتابه|القرآن|الآية)")
_QUOTE = re.compile(r"[\"“«﴿]([^\"”»﴾]{6,600})[\"”»﴾]")


# ------------------------------------------------------------------ fetching


def _api(params: dict[str, str]) -> dict:  # type: ignore[type-arg]
    req = urllib.request.Request(
        API,
        data=urllib.parse.urlencode({**params, "format": "json"}).encode(),
        headers={"User-Agent": USER_AGENT},
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)  # type: ignore[no-any-return]


def fetch() -> int:
    """Download every page under the Ihya's title into DATA_DIR (one JSON file per page)."""
    titles: list[str] = []
    cont: dict[str, str] = {}
    while True:
        d = _api(
            {"action": "query", "list": "allpages", "apprefix": TITLE, "aplimit": "500", **cont}
        )
        titles += [p["title"] for p in d["query"]["allpages"]]
        if "continue" not in d:
            break
        cont = d["continue"]
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    n = 0
    for i in range(0, len(titles), 20):
        d = _api(
            {
                "action": "query",
                "titles": "|".join(titles[i : i + 20]),
                "prop": "revisions",
                "rvprop": "content|ids",
                "rvslots": "main",
            }
        )
        for p in d["query"]["pages"].values():
            rev = p["revisions"][0]
            (DATA_DIR / f"{p['pageid']}.json").write_text(
                json.dumps(
                    {
                        "title": p["title"],
                        "pageid": p["pageid"],
                        "revid": rev["revid"],
                        "wikitext": rev["slots"]["main"]["*"],
                    },
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )
            n += 1
        time.sleep(1)  # be gentle with Wikimedia
    return n


# ------------------------------------------------------------------ cleaning and splitting


def _strip_templates(t: str) -> str:
    """Remove {{...}} templates, including nested ones."""
    out, depth, i = [], 0, 0
    while i < len(t):
        if t.startswith("{{", i):
            depth += 1
            i += 2
        elif t.startswith("}}", i) and depth:
            depth -= 1
            i += 2
        else:
            if not depth:
                out.append(t[i])
            i += 1
    return "".join(out)


def clean(wikitext: str) -> list[tuple[str, str]]:
    """Wiki markup → [(section heading, paragraph)], in reading order."""
    t = re.sub(r"<ref[^>]*>.*?</ref>|<ref[^>]*/>", " ", wikitext, flags=re.S)
    t = _strip_templates(t)
    t = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", t)  # [[target|label]] → label
    t = re.sub(r"<[^>]+>", " ", t)
    t = t.replace("'''", "").replace("''", "")
    section, out = "", []
    for line in t.splitlines():
        line = line.strip()
        if not line or line.startswith(("[[تصنيف", "__")):
            continue
        h = re.match(r"^=+\s*(.*?)\s*=+$", line)
        if h:
            section = h.group(1).strip()
            continue
        line = re.sub(r"^[*#:;]+\s*", "", line)
        line = re.sub(r"\s{2,}", " ", line).strip()
        if len(line) >= 20:
            out.append((section, line))
    return out


def _split_long(p: str) -> list[str]:
    parts, cur = [], ""
    for sent in re.split(r"(?<=[.؟!:])\s+", p):
        while len(sent) > MAX_CHARS:  # one very long sentence: cut at the last space
            cut = sent.rfind(" ", 0, MAX_CHARS)
            cut = cut if cut > 0 else MAX_CHARS
            if cur:
                parts.append(cur.strip())
                cur = ""
            parts.append(sent[:cut].strip())
            sent = sent[cut:]
        if len(cur) + len(sent) + 1 > MAX_CHARS and cur:
            parts.append(cur.strip())
            cur = ""
        cur += " " + sent
    if cur.strip():
        parts.append(cur.strip())
    return parts


@dataclass
class Piece:
    book: str
    chapter: str
    section: str
    text: str
    page_id: int
    revid: int
    links: list[tuple[str, str, float]] = field(default_factory=list)  # (start, end, score)
    label: str = REF_LABEL

    @property
    def ref(self) -> str:
        where = " › ".join(x for x in (self.book, self.chapter, self.section) if x)
        return f"{self.label}, {where}"


def pieces_of(page: dict) -> list[Piece]:  # type: ignore[type-arg]
    parts = str(page["title"]).split("/")
    book = parts[1] if len(parts) > 1 else ""
    chapter = parts[2] if len(parts) > 2 else ""
    out: list[Piece] = []
    cur_sec, cur = None, ""
    for sec, para in clean(str(page["wikitext"])):
        if cur and (sec != cur_sec or len(cur) + len(para) + 1 > MAX_CHARS):
            out += [
                Piece(book, chapter, cur_sec or "", p, page["pageid"], page["revid"])
                for p in _split_long(cur)
            ]
            cur = ""
        cur_sec = sec
        cur = f"{cur} {para}".strip()
    if cur:
        out += [
            Piece(book, chapter, cur_sec or "", p, page["pageid"], page["revid"])
            for p in _split_long(cur)
        ]
    return out


# ------------------------------------------------------------------ linking quotations to ayahs


def quotations(t: str) -> list[tuple[str, bool]]:
    """Quoted text in a piece, each with whether an "Allah said" cue comes just before it."""
    out = []
    for m in _QUOTE.finditer(t):
        # "... - يعني العلم - ..." asides inside a quotation (a few words between dashes)
        q = re.sub(r"\s-\s(?:يعني|أي)[^-]{1,40}\s-\s", " ", m.group(1))
        before = t[max(0, m.start() - 40) : m.start()]
        out.append((q, bool(_CUE.search(before))))
    return out


def link(piece: Piece, finder: QuranFinder) -> None:
    seen: set[str] = set()
    for whole, cue in quotations(piece.text):
        # Several ayahs are sometimes quoted together, joined by dashes: try the whole quotation,
        # then each part on its own.
        parts = [whole, *[x for x in re.split(r"\s[-–]\s|…|\.\.\.", whole) if x.strip()]]
        for q in parts if len(parts) > 2 else parts[:1]:
            words = tokenise(q)
            if len(words) < MIN_QUOTE_WORDS:
                continue
            found = finder.find(words, limit=1)
            if not found:
                continue
            m = found[0]
            need = SCORE_WITH_CUE if cue else SCORE_WITHOUT_CUE
            if m.score < need or (not cue and len(words) < 5) or m.start in seen:
                continue
            seen.add(m.start)
            piece.links.append((m.start, m.end, m.score))


def build(finder: QuranFinder) -> list[Piece]:
    files = sorted(DATA_DIR.glob("*.json"))
    if not files:
        raise SystemExit(f"{DATA_DIR} is empty: run `python -m tadabbur_jobs ingest_ihya fetch`")
    out: list[Piece] = []
    for f in files:
        page = json.loads(f.read_text(encoding="utf-8"))
        for p in pieces_of(page):
            link(p, finder)
            out.append(p)
    return out


def write_csv(pieces: list[Piece], path: Path = CSV_PATH) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8-sig") as f:  # -sig: Excel reads Arabic
        w = csv.writer(f)
        w.writerow(
            ["piece", "book", "chapter", "section", "ayahs", "match_scores", "chars", "text"]
        )
        for i, p in enumerate(pieces, 1):
            w.writerow(
                [
                    i,
                    p.book,
                    p.chapter,
                    p.section,
                    " ".join(s if s == e else f"{s}-{e}" for s, e, _ in p.links),
                    " ".join(f"{sc:.2f}" for _, _, sc in p.links),
                    len(p.text),
                    p.text,
                ]
            )


# ------------------------------------------------------------------ English translation (Vol. I)
#
# The owner's scanned PDF has no text layer; its 133 spreads were read with Apple's on-device
# text recognition into EN_DIR (one .txt per spread, pages split by "=====PAGE BREAK=====").
# The translation cites ayahs as "- 3: 18"; each reference is checked against the Saheeh
# International translation of that ayah and its neighbours (this edition's numbering is
# sometimes one or two off) and kept only when the words agree.

_REF = re.compile(r"\b(\d{1,3})\s?:\s?(\d{1,3})\b")
_RUNNING_HEAD = re.compile(r"^(vol-?\s?i|the book of worship|\d{1,3})$", re.I)
_STOP = set(
    [
        "the",
        "a",
        "an",
        "and",
        "of",
        "to",
        "in",
        "is",
        "are",
        "was",
        "were",
        "be",
        "he",
        "his",
        "him",
        "it",
        "its",
        "they",
        "them",
        "their",
        "you",
        "your",
        "we",
        "our",
        "us",
        "i",
        "me",
        "my",
        "who",
        "which",
        "that",
        "this",
        "those",
        "these",
        "for",
        "on",
        "with",
        "as",
        "by",
        "at",
        "from",
        "or",
        "not",
        "no",
        "but",
        "so",
        "if",
        "will",
        "shall",
        "has",
        "have",
        "had",
        "do",
        "does",
        "did",
        "say",
        "says",
        "said",
        "god",
        "allah",
        "lord",
        "o",
    ]
)


_SYNONYMS = {
    "apostle": "messenger",
    "prophet": "messenger",
    "raiment": "clothing",
    "garment": "clothing",
    "learned": "knowledge",
    "knowledg": "knowledge",
    "learning": "knowledge",
    "wise": "wisdom",
    "illiterate": "know",
    "piety": "righteousness",
    "pious": "righteous",
    "chastisement": "punishment",
    "torment": "punishment",
    "paradise": "garden",
    "gardens": "garden",
    "hell": "fire",
    "verily": "",
    "lo": "",
    "thee": "you",
    "thou": "you",
    "thy": "your",
    "ye": "you",
}


def _words(t: str) -> set[str]:
    """Content words cut to a 5-letter stem, with old-translation words mapped to modern ones."""
    out = set()
    for w in re.findall(r"[a-z]{3,}", t.lower()):
        w = _SYNONYMS.get(w, w)
        if w and w not in _STOP:
            out.add(w[:5])
    return out


def en_pages() -> list[tuple[int, str, str]]:
    """[(spread number, running head (chapter), page text)] in reading order."""
    files = sorted(EN_DIR.glob("*.txt"))
    if not files:
        raise SystemExit(f"{EN_DIR} is empty: OCR the scanned PDF first (see DECISIONS #83)")
    out = []
    for f in files:
        for half in f.read_text(encoding="utf-8").split("=====PAGE BREAK====="):
            head, body = "", list[str]()
            for line in half.strip().splitlines():
                line = line.strip()
                if not line:
                    continue
                if not body and _RUNNING_HEAD.match(line):
                    continue
                if not body and not head and line.isupper() and len(line) < 40:
                    head = line.title()
                    continue
                body.append(line)
            if body:
                out.append((int(f.stem), head, " ".join(body)))
    return out


def en_pieces() -> list[Piece]:
    out: list[Piece] = []
    chapter, buf, spread = "", "", 0
    for n, head, body in en_pages():
        if head and head != chapter and buf:
            out += [Piece("Vol. I", chapter, "", p, spread, 0) for p in _split_long(buf)]
            buf = ""
        chapter = head or chapter
        spread = n
        buf = f"{buf} {re.sub(r'-\s+(?=[a-z])', '', body)}".strip()  # re-join hyphenated words
        if len(buf) > MAX_CHARS * 4:
            parts = _split_long(buf)
            out += [Piece("Vol. I", chapter, "", p, spread, 0) for p in parts[:-1]]
            buf = parts[-1]
    if buf:
        out += [Piece("Vol. I", chapter, "", p, spread, 0) for p in _split_long(buf)]
    return out


def _quoted(t: str, ref_at: int) -> str:
    """The words a reference points back to: from the last "says:" (or similar) up to it."""
    seg = t[max(0, ref_at - 400) : ref_at]
    cut = max(seg.rfind(x) for x in ("says:", "said:", "saying:", "Quran:", "verse:"))
    return seg[cut + 5 :] if cut >= 0 else seg[-200:]


def _score(quoted: set[str], ayah: str) -> float:
    words = _words(ayah)
    return len(quoted & words) / len(quoted) if quoted and words else 0.0


def en_link(piece: Piece, translations: dict[str, str], counts: dict[int, int]) -> None:
    """Keep a "s: a" reference only when the quoted words agree with that ayah. Old editions
    number some ayahs one or two off, so neighbours are tried; failing that, the best match in
    the whole surah is taken if it is clearly right."""
    seen: set[str] = set()
    for m in _REF.finditer(piece.text):
        s, a = int(m.group(1)), int(m.group(2))
        n = counts.get(s, 0)
        if not (1 <= s <= 114 and n):
            continue
        quoted = _words(_quoted(piece.text, m.start()))
        if len(quoted) < 3:
            continue
        near = [
            (_score(quoted, translations.get(f"{s}:{x}", "")), -abs(x - a), x)
            for x in range(max(1, a - 2), min(n, a + 2) + 1)
        ]
        best = max(near) if near else (0.0, 0, 0)
        if best[0] < 0.3:
            whole = sorted(
                ((_score(quoted, translations.get(f"{s}:{x}", "")), 0, x) for x in range(1, n + 1)),
                reverse=True,
            )
            if (
                whole
                and whole[0][0] >= 0.45
                and (len(whole) < 2 or whole[0][0] - whole[1][0] >= 0.15)
            ):
                best = whole[0]
        if best[0] >= 0.3:
            key = f"{s}:{best[2]}"
            if key not in seen:
                seen.add(key)
                piece.links.append((key, key, round(best[0], 2)))


# ------------------------------------------------------------------ database


async def quran_finder(db: AsyncSession) -> QuranFinder:
    rows = (
        await db.execute(
            text("""select a.verse_key, array_agg(w.text_normalised order by w.position)
                    from public.ayahs a join public.words w on w.ayah_id = a.id
                    group by a.id, a.verse_key order by a.id""")
        )
    ).all()
    return QuranFinder([(str(r[0]), [str(w) for w in r[1]]) for r in rows])


async def store(
    db: AsyncSession,
    pieces: list[Piece],
    *,
    name: str = SOURCE_NAME,
    licence: str = "public_domain",
    attribution: str = ATTRIBUTION,
    url: str | None = URL,
    lang: str = "ar",
) -> int:
    require_licensed(name, licence)  # §11.2: never a pending/denied source
    sid = await db.scalar(
        text("""insert into public.sources (type, name, licence_status, attribution_text, url)
                values ('book', :n, :l, :a, :u)
                on conflict (name) do update set licence_status = excluded.licence_status,
                  attribution_text = excluded.attribution_text, url = excluded.url
                returning id"""),
        {"n": name, "l": licence, "a": attribution, "u": url},
    )
    # Replace what nothing cites; cited passages stay so published cards keep their sources.
    await db.execute(
        text("""delete from public.passages p where p.source_id = :s
                and not exists (select 1 from public.citations c where c.passage_id = p.id)"""),
        {"s": sid},
    )
    ids = {
        str(r[0]): int(r[1])
        for r in (await db.execute(text("select verse_key, id from public.ayahs"))).all()
    }
    n = 0
    for p in pieces:
        for start, end, _ in p.links:
            a, b = ids.get(start), ids.get(end)
            if a is None or b is None:
                continue
            await db.execute(
                text("""insert into public.passages
                          (source_id, ayah_start_id, ayah_end_id, language, text, grading, ref)
                        select :s, :a, :b, :lang, :t, 'unknown', :r
                        where not exists (select 1 from public.passages
                          where source_id = :s and ayah_start_id = :a and text = :t)"""),
                {"s": sid, "a": a, "b": max(a, b), "lang": lang, "t": p.text, "r": p.ref},
            )
            n += 1
    await db.commit()
    return n


async def run(cmd: str, edition: str) -> int:
    engine = create_async_engine(
        os.environ.get(
            "DATABASE_URL", "postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres"
        ),
        connect_args={"statement_cache_size": 0},  # works through the Supabase pooler too
    )
    async with async_sessionmaker(engine)() as db:
        if edition == "ar":
            pieces = build(await quran_finder(db))
            path, kw = CSV_PATH, {}
        else:
            rows = (
                await db.execute(
                    text("""select a.verse_key, t.text from public.translations t
                            join public.ayahs a on a.id = t.ayah_id
                            where t.language = 'en' order by t.resource_id""")
                )
            ).all()
            tr: dict[str, str] = {}
            for k, v in rows:
                tr.setdefault(str(k), str(v))
            counts = {
                int(r[0]): int(r[1])
                for r in (
                    await db.execute(text("select number, ayah_count from public.surahs"))
                ).all()
            }
            pieces = en_pieces()
            for p in pieces:
                en_link(p, tr, counts)
            path = EN_CSV_PATH
            kw = {
                "name": EN_SOURCE_NAME,
                "licence": "licensed",  # publisher's permission, DECISIONS #83
                "attribution": EN_ATTRIBUTION,
                "url": None,
                "lang": "en",
            }
            for p in pieces:  # e.g. "Ihya (tr. Fazl-ul-Karim), Vol. I, Knowledge (scan p. 10)"
                p.book, p.label = "", EN_REF_LABEL
                p.section = f"(scan p. {p.page_id})"
        write_csv(pieces, path)
        linked = [p for p in pieces if p.links]
        print(
            f"ingest_ihya ({edition}): {len(pieces)} pieces, {len(linked)} quote ayahs "
            f"({sum(len(p.links) for p in linked)} links) → {path}",
            file=sys.stderr,
        )
        if cmd == "load":
            n = await store(db, pieces, **kw)  # type: ignore[arg-type]
            print(f"ingest_ihya ({edition}): {n} passages stored", file=sys.stderr)
    await engine.dispose()
    return 0


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(prog="ingest_ihya")
    p.add_argument("command", choices=["fetch", "csv", "load"])
    p.add_argument(
        "--edition",
        choices=["ar", "en"],
        default="ar",
        help="ar: Arabic original (Wikisource); en: Fazl-ul-Karim's translation, Vol. I",
    )
    args = p.parse_args(argv)
    if args.command == "fetch":
        print(f"ingest_ihya: saved {fetch()} pages to {DATA_DIR}", file=sys.stderr)
        return 0
    return asyncio.run(run(args.command, args.edition))
