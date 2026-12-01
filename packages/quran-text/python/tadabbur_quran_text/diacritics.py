"""Vowel-mark comparison for tashkeel checks (phase 2, behind a flag).

Keeps harakat but unifies spelling conventions that are not recitation mistakes: Uthmani alef
wasla / dagger alef / maddah / hamza seats vs. modern spelling.
"""

from .normalise import normalise

_ORTHO = str.maketrans(
    {
        "ٱ": "ا",
        "آ": "ا",
        "أ": "ا",
        "إ": "ا",
        "ى": "ي",
        "ؤ": "و",
        "ئ": "ي",
        "ٰ": None,
        "ٓ": None,
        "ٔ": None,
        "ٕ": None,
    }
)


def diacritics_key(word: str) -> str:
    # Alef letters are dropped too: a long "a" spelled with a dagger alef (Uthmani) or a written
    # alef (modern) is the same recitation; only the vowel marks are compared.
    return normalise(word, strip_tashkeel=False).translate(_ORTHO).replace("ا", "")


def diacritised_tokens(text: str) -> list[str]:
    return diacritics_key(text).split()


def same_vowels(expected: str, heard: str) -> bool:
    """True if the vowel marks match. Words without any marks (e.g. an engine that outputs bare
    letters) are never treated as a mistake: we prefer missing one over a false flag."""
    h = diacritics_key(heard)
    if not any("ً" <= ch <= "ْ" for ch in h):
        return True
    return diacritics_key(expected) == h
