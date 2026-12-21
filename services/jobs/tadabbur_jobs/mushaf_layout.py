"""mushaf_layout: the 604-page, 15-line Madani mushaf layout for the Hifz mushaf view.

Only *where* words sit (page and line) comes from here; the Quran text itself always comes from
our own database through the API, so nothing in the app can alter it. Source: the public Quran.com
API v4 (`verses/by_page/{n}?words=true&word_fields=line_number,page_number`), which is the same
Quran Foundation data the text was loaded from (DECISIONS #85).

Output (`apps/mobile/src/data/mushafLayout.json`), one entry per page:
    {"j": juz, "h": hizb, "s": surah of the first word, "l": [line, ...]}
where a line is one of
    "H112"                          surah header (banner) for surah 112
    "B"                             bismillah line
    [[s, a, from, to, end], ...]    word positions from..to of ayah s:a; end = 1 when the ayah's
                                    end marker (its number) sits on this line
Pages 1 and 2 have 8 lines (centred); every other page has 15.

    python -m tadabbur_jobs mushaf_layout              # fetch (cached in .cache/) and write
"""

import argparse
import concurrent.futures as cf
import json
import sys
import time
import urllib.request
from collections import defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
CACHE = ROOT / ".cache" / "quran" / "mushaf_pages.json"
OUT = ROOT / "apps" / "mobile" / "src" / "data" / "mushafLayout.json"
API = "https://api.quran.com/api/v4/verses/by_page/{p}?words=true&word_fields=line_number,page_number&fields=hizb_number,juz_number&per_page=50&page={n}"
USER_AGENT = "TadabburContentLoader/0.1 (educational Quran app)"
PAGES = 604
NO_BISMILLAH = {1, 9}  # al-Fatihah's bismillah is ayah 1; at-Tawbah has none

Line = str | list[list[int]]


def _fetch_page(p: int) -> tuple[int, list[dict[str, Any]]]:
    out: list[dict[str, Any]] = []
    n = 1
    while True:
        req = urllib.request.Request(API.format(p=p, n=n), headers={"User-Agent": USER_AGENT})
        for i in range(5):
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    d = json.load(r)
                break
            except OSError:
                if i == 4:
                    raise
                time.sleep(2 * (i + 1))
        out += [
            {
                "k": v["verse_key"],
                "juz": v["juz_number"],
                "hizb": v["hizb_number"],
                "w": [
                    [w["position"], w["line_number"], w["page_number"], w["char_type_name"]]
                    for w in v["words"]
                ],
            }
            for v in d["verses"]
        ]
        if not d["pagination"].get("next_page"):
            return p, out
        n += 1


def fetch() -> dict[str, list[dict[str, Any]]]:
    if CACHE.exists():
        return json.loads(CACHE.read_text())  # type: ignore[no-any-return]
    with cf.ThreadPoolExecutor(6) as ex:
        raw = {str(p): vs for p, vs in ex.map(_fetch_page, range(1, PAGES + 1))}
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps(raw))
    return raw


def build_page(p: int, verses: list[dict[str, Any]], next_first: str | None) -> dict[str, Any]:
    """`next_first`: verse key of the first word on the next page (for a header at the bottom)."""
    by_line: dict[int, list[list[int]]] = defaultdict(list)
    for v in verses:
        s, a = (int(x) for x in v["k"].split(":"))
        for pos, line, page, kind in v["w"]:
            if page != p:
                raise ValueError(f"page {p}: {v['k']} word {pos} is on page {page}")
            segs = by_line[line]
            if kind == "end":
                if segs and segs[-1][:2] == [s, a]:
                    segs[-1][4] = 1
                else:  # the number alone at the start of a line
                    segs.append([s, a, pos, pos - 1, 1])
                continue
            if segs and segs[-1][:2] == [s, a] and segs[-1][3] == pos - 1:
                segs[-1][3] = pos
            else:
                segs.append([s, a, pos, pos, 0])
    n_lines = 8 if p <= 2 else 15
    lines: list[Line] = []
    run: list[int] = []

    def close_run(before: list[list[int]] | None) -> None:
        if not run:
            return
        if before and before[0][1] == 1 and before[0][2] == 1:  # ayah 1 follows
            s = before[0][0]
            if len(run) >= 2:
                lines.extend([f"H{s}", "B"] + [""] * (len(run) - 2))
            elif s in NO_BISMILLAH or (run[0] == 1 and p <= 2):
                lines.append(f"H{s}")
            else:
                lines.append("B")  # the header is at the bottom of the previous page
        elif before is None and next_first and next_first.endswith(":1"):
            nxt = int(next_first.split(":")[0])
            lines.extend([f"H{nxt}"] + [""] * (len(run) - 1))
        else:
            lines.extend([""] * len(run))
        run.clear()

    for ln in range(1, n_lines + 1):
        if ln in by_line:
            close_run(by_line[ln])
            lines.append(by_line[ln])
        else:
            run.append(ln)
    close_run(None)
    while lines and lines[-1] == "":
        lines.pop()
    first = verses[0]["k"]
    return {
        "j": verses[0]["juz"],
        "h": verses[0]["hizb"],
        "s": int(first.split(":")[0]),
        "l": lines,
    }


def build(raw: dict[str, list[dict[str, Any]]]) -> list[dict[str, Any]]:
    out = []
    for p in range(1, PAGES + 1):
        nxt = raw.get(str(p + 1))
        out.append(build_page(p, raw[str(p)], nxt[0]["k"] if nxt else None))
    return out


def main(argv: list[str]) -> int:
    argparse.ArgumentParser(prog="mushaf_layout").parse_args(argv)
    pages = build(fetch())
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(pages, separators=(",", ":")))
    print(
        f"mushaf_layout: {len(pages)} pages → {OUT} ({OUT.stat().st_size // 1024} KB)",
        file=sys.stderr,
    )
    return 0
