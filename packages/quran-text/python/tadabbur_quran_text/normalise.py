"""Arabic normalisation for comparing recited text with expected Quran text.

Used ONLY for matching/alignment. Never use the output for display: Quran text shown
to users must be the original, unaltered Uthmani text (CLAUDE.md §5.2).
Mirror of ts/normalise.ts; both must pass test-vectors/normalise.json.
"""

import re
import unicodedata

# Harakat, tanwin, shadda, sukun, and extended marks (U+064B–U+065F) plus dagger alef (U+0670).
_TASHKEEL = re.compile("[ً-ٰٟ]")
# Quranic annotation marks: small high letters, waqf signs, ayah-end sign (U+06D6–U+06ED).
_QURANIC_MARKS = re.compile("[ۖ-ۭ]")
_TATWEEL = "ـ"
_LETTER_MAP = str.maketrans(
    {
        "آ": "ا",  # آ → ا
        "أ": "ا",  # أ → ا
        "إ": "ا",  # إ → ا
        "ٱ": "ا",  # ٱ (wasla) → ا
        "ى": "ي",  # ى → ي
        "ة": "ه",  # ة → ه
        "ؤ": "و",  # ؤ → و
        "ئ": "ي",  # ئ → ي
    }
)
_SPACES = re.compile(r"\s+")


def normalise(text: str, *, strip_tashkeel: bool = True) -> str:
    out = unicodedata.normalize("NFC", text)
    out = out.replace(_TATWEEL, "")
    out = _QURANIC_MARKS.sub("", out)
    if strip_tashkeel:
        out = _TASHKEEL.sub("", out)
        out = out.translate(_LETTER_MAP)
    return _SPACES.sub(" ", out).strip()


def tokenise(text: str, *, strip_tashkeel: bool = True) -> list[str]:
    norm = normalise(text, strip_tashkeel=strip_tashkeel)
    return norm.split(" ") if norm else []
