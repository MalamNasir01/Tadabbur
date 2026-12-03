"""Build the Hausa review spreadsheet for the Hausa editor (OPEN_ITEMS #30).

    python3 scripts/hausa-review-sheet.py   ->  docs/i18n/Tadabbur-Hausa-review.xlsx

One row per app text (English beside the current Hausa draft) plus the Hausa store listing.
The editor fills in "Correct?" and "Corrected Hausa"; the "Key" column lets us put each
correction back into apps/mobile/src/i18n/ha.json. Needs openpyxl.
"""

import json
import re
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parents[1]
I18N = ROOT / "apps/mobile/src/i18n"
OUT = ROOT / "docs/i18n/Tadabbur-Hausa-review.xlsx"

# Where each group of texts appears, in the editor's words. Order = order in the sheet.
SECTIONS = {
    "tabs": "Bottom menu",
    "common": "Buttons used everywhere",
    "onboarding": "First-time welcome screens",
    "signin": "Signing in",
    "today": "Today (home screen)",
    "quran": "Quran list and search",
    "reader": "Reading a surah",
    "card": "Tadabbur Card (meaning, context, lessons, action)",
    "ask": "Ask a question about an ayah",
    "report": "Report a problem with content",
    "hifz": "Hifz (memorisation and recitation)",
    "journal": "Journal (actions and voice notes)",
    "reminder": "Reminder notifications",
    "circles": "Circles (study groups and teachers)",
    "account": "Account, privacy and kid mode",
    "settings": "Settings",
    "sample": "Other",
    "comingSoon": "Other",
    "attribution": "Other",
}

GREEN = "1E5631"
PAPER = "FAF6EC"
GOLD_SOFT = "F3E7CF"
INPUT = "FFFDF6"
thin = Side(style="thin", color="E6DFCC")
BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)
WRAP = Alignment(wrap_text=True, vertical="top")
HEAD_FONT = Font(bold=True, color="FFFFFF", name="Calibri", size=11)
HEAD_FILL = PatternFill("solid", fgColor=GREEN)


def flat(d: dict, prefix: str = "") -> dict[str, str]:
    out: dict[str, str] = {}
    for k, v in d.items():
        key = f"{prefix}.{k}" if prefix else k
        if isinstance(v, dict):
            out.update(flat(v, key))
        else:
            out[key] = str(v)
    return out


def section_of(key: str) -> str:
    return SECTIONS.get(key.split(".")[0], "Other")


def note_for(key: str, en: str) -> str:
    notes = []
    if re.search(r"\{\{\w+\}\}", en):
        notes.append("Keep every {{…}} exactly as it is: the app puts a number or name there.")
    if key.endswith("_one"):
        notes.append("Used when the number is 1.")
    elif key.endswith("_other"):
        notes.append("Used when the number is not 1.")
    if key.startswith("tabs."):
        notes.append("Very short: shown under a small icon.")
    if key.startswith("reminder."):
        notes.append("Phone notification: keep it short.")
    return " ".join(notes)


def header(ws, cols: list[tuple[str, int]]) -> None:
    for i, (name, width) in enumerate(cols, 1):
        c = ws.cell(row=1, column=i, value=name)
        c.font, c.fill, c.border = HEAD_FONT, HEAD_FILL, BORDER
        c.alignment = Alignment(wrap_text=True, vertical="center")
        ws.column_dimensions[c.column_letter].width = width
    ws.row_dimensions[1].height = 30
    ws.freeze_panes = "A2"


def build() -> Path:
    en = flat(json.loads((I18N / "en.json").read_text()))
    ha = flat(json.loads((I18N / "ha.json").read_text()))
    order = list(dict.fromkeys(SECTIONS.values()))
    keys = sorted(en, key=lambda k: (order.index(section_of(k)), list(en).index(k)))

    wb = Workbook()

    # 1. How to review
    ws = wb.active
    ws.title = "How to review"
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 100
    lines = [
        ("Tadabbur: Hausa review", Font(bold=True, size=18, color=GREEN)),
        (
            "Thank you for helping! Every Hausa text in the app is a first draft. Please check it reads naturally and correctly.",
            None,
        ),
        ("", None),
        ("How to fill it in", Font(bold=True, size=13, color=GREEN)),
        (
            '1. Open the sheet "App texts". Each row is one piece of text in the app, with the English beside the Hausa.',
            None,
        ),
        ('2. In "Correct?" choose Yes, or Needs change.', None),
        (
            '3. If it needs a change, write your Hausa in "Corrected Hausa". Add anything else in "Comments".',
            None,
        ),
        (
            '4. Do the same in the sheet "Store listing" (the text people read in the Play Store).',
            None,
        ),
        ("5. Save the file and send it back. Partly finished is fine; send what you have.", None),
        ("", None),
        ("Please keep in mind", Font(bold=True, size=13, color=GREEN)),
        (
            "• Keep anything in double curly brackets exactly as it is, e.g. {{count}} or {{name}}. The app puts a number or a name there.",
            None,
        ),
        ("• Short is better: many texts sit on small buttons and phone screens.", None),
        (
            "• Use the Islamic terms your students and readers would use (aya, sura, haddace, tafsiri…). If you prefer a different word, tell us and we will use it everywhere.",
            None,
        ),
        (
            '• The tone should be warm and gentle, never blaming. For example, a missed action is "Not yet", never "Failed".',
            None,
        ),
        (
            "• Quran translations are not in this file: they come from published translations (Abubakar Mahmud Gumi) and are never changed by us.",
            None,
        ),
        ('• The column "Key" is for the developers. Please leave it unchanged.', None),
    ]
    for r, (text, font) in enumerate(lines, 1):
        c = ws.cell(row=r, column=1, value=text)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        if font:
            c.font = font

    # 2. App texts
    ws = wb.create_sheet("App texts")
    cols = [
        ("#", 5),
        ("Where in the app", 24),
        ("English", 42),
        ("Hausa (current draft)", 42),
        ("Correct?", 14),
        ("Corrected Hausa", 42),
        ("Comments", 30),
        ("Note", 30),
        ("Key", 26),
    ]
    header(ws, cols)
    dv = DataValidation(type="list", formula1='"Yes,Needs change"', allow_blank=True)
    ws.add_data_validation(dv)
    last = None
    for i, k in enumerate(keys, 1):
        r = i + 1
        sec = section_of(k)
        row = [i, sec, en[k], ha.get(k, ""), None, None, None, note_for(k, en[k]), k]
        for col, val in enumerate(row, 1):
            c = ws.cell(row=r, column=col, value=val)
            c.alignment, c.border = WRAP, BORDER
        if sec != last:  # shade the first row of each section so screens are easy to find
            ws.cell(row=r, column=2).font = Font(bold=True, color=GREEN)
            last = sec
        for col in (5, 6, 7):
            ws.cell(row=r, column=col).fill = PatternFill("solid", fgColor=INPUT)
        ws.cell(row=r, column=4).fill = PatternFill("solid", fgColor=GOLD_SOFT)
        ws.cell(row=r, column=8).font = Font(italic=True, color="5F6B66", size=9)
        ws.cell(row=r, column=9).font = Font(color="9AA8A0", size=9)
        dv.add(f"E{r}")
    ws.auto_filter.ref = f"A1:I{len(keys) + 1}"

    # 3. Store listing (paragraph by paragraph)
    ws = wb.create_sheet("Store listing")
    header(
        ws,
        [
            ("#", 5),
            ("English", 55),
            ("Hausa (current draft)", 55),
            ("Correct?", 14),
            ("Corrected Hausa", 55),
            ("Comments", 30),
        ],
    )
    dv2 = DataValidation(type="list", formula1='"Yes,Needs change"', allow_blank=True)
    ws.add_data_validation(dv2)

    def items(name: str) -> list[str]:
        """Listing lines a reader sees, in the same order in both files: name, subtitle,
        description intro, the feature bullets, the closing line (English adds "What's new")."""
        out = []
        for line in (ROOT / "docs/store" / name).read_text().splitlines():
            line = line.strip()
            if (
                not line
                or line.startswith("#")
                or line in ("**Description:**", "**Bayani:**")
                or line.startswith("**Screenshots")
                or re.match(r"\d+\.", line)
                or "Keywords" in line
            ):
                continue
            out.append(re.sub(r"\*\*", "", line).removeprefix("- "))
        return out

    en_p, ha_p = items("listing-en.md"), items("listing-ha.md")
    for i in range(max(len(en_p), len(ha_p))):
        r = i + 2
        row = [
            i + 1,
            en_p[i] if i < len(en_p) else "",
            ha_p[i] if i < len(ha_p) else "(not written yet: please write it)",
            None,
            None,
            None,
        ]
        for col, val in enumerate(row, 1):
            c = ws.cell(row=r, column=col, value=val)
            c.alignment, c.border = WRAP, BORDER
        for col in (4, 5, 6):
            ws.cell(row=r, column=col).fill = PatternFill("solid", fgColor=INPUT)
        ws.cell(row=r, column=3).fill = PatternFill("solid", fgColor=GOLD_SOFT)
        dv2.add(f"D{r}")

    for s in wb.worksheets:
        s.sheet_properties.tabColor = GREEN
    OUT.parent.mkdir(parents=True, exist_ok=True)
    wb.save(OUT)
    return OUT


if __name__ == "__main__":
    p = build()
    print(p)
