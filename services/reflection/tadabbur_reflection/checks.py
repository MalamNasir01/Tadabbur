"""Automatic checks on every AI draft (§11.2). A draft that fails any `error` never reaches
`auto_checked`; it goes to reviewers flagged with the reasons. These checks are a safety net,
not a substitute for scholar review."""

import re
from dataclasses import asdict, dataclass
from typing import Literal

from .schema import Draft, Passage

Severity = Literal["error", "warning"]

MAX_GRADE = 10.0  # roughly secondary-school reading level
MAX_WORDS_PER_SENTENCE = 60

_HADITH_MARKERS = re.compile(
    r"\b(prophet|messenger)\b[^.]{0,60}\b(said|says|stated|taught)\b|\bnarrated\b|"
    r"\breported (that|by)\b|\bhadith\b|ﷺ|\bsunnah\b",
    re.IGNORECASE,
)
_RULING = re.compile(
    r"\b(it is|is|are)\s+(haram|halal|forbidden|obligatory|fard|wajib|makruh|mustahabb|"
    r"permissible|impermissible|sinful)\b|"
    r"\byou (must|are obliged to|are required to)\b|\bfatwa\b|\bit is (not )?allowed\b",
    re.IGNORECASE,
)
_QUOTE = re.compile(r"[\"“]([^\"”]{12,})[\"”]")
_WORD = re.compile(r"[A-Za-zÀ-ÿʼ']+")
_STOP = frozenset(
    [
        "the",
        "a",
        "an",
        "and",
        "or",
        "of",
        "to",
        "in",
        "on",
        "for",
        "with",
        "is",
        "are",
        "was",
        "were",
        "be",
        "that",
        "this",
        "it",
        "as",
        "by",
        "at",
        "from",
        "his",
        "her",
        "their",
        "our",
        "we",
        "you",
        "they",
        "he",
        "she",
        "them",
        "us",
        "not",
        "no",
        "who",
        "which",
        "what",
    ]
)


@dataclass(frozen=True)
class Issue:
    code: str
    message: str
    sentence_id: str | None = None
    severity: Severity = "error"


@dataclass(frozen=True)
class CheckResult:
    passed: bool
    issues: list[Issue]

    def to_json(self) -> dict[str, object]:
        return {"passed": self.passed, "issues": [asdict(i) for i in self.issues]}


def _content_words(text: str) -> set[str]:
    return {w.lower() for w in _WORD.findall(text) if w.lower() not in _STOP and len(w) > 2}


def overlap(claim: str, source: str) -> float:
    """Share of the claim's content words that appear in the source (0–1)."""
    c = _content_words(claim)
    return len(c & _content_words(source)) / len(c) if c else 1.0


def _syllables(word: str) -> int:
    groups = re.findall(r"[aeiouy]+", word.lower())
    n = len(groups) - (1 if word.lower().endswith("e") and len(groups) > 1 else 0)
    return max(1, n)


def reading_grade(text: str) -> float:
    """Flesch–Kincaid grade level."""
    sentences = max(1, len(re.findall(r"[.!?]+", text)) or 1)
    words = _WORD.findall(text)
    if not words:
        return 0.0
    syl = sum(_syllables(w) for w in words)
    return 0.39 * (len(words) / sentences) + 11.8 * (syl / len(words)) - 15.59


def check_draft(draft: Draft, retrieved: list[Passage]) -> CheckResult:
    by_id = {p.id: p for p in retrieved}
    issues: list[Issue] = []
    known = {sid for sid, _ in draft.units()}

    for c in draft.citations:
        if c.sentence_id not in known:
            issues.append(
                Issue(
                    "unknown_sentence",
                    f"citation for unknown sentence '{c.sentence_id}'",
                    severity="warning",  # extra citations are harmless; missing ones are not
                )
            )

    for sid, text in draft.units():
        cited = draft.cited(sid)
        # 1. Every sentence cites at least one retrieved passage.
        if not cited:
            issues.append(Issue("no_citation", "sentence has no citation", sid))
            continue
        stray = [p for p in cited if p not in by_id]
        if stray:
            issues.append(Issue("unknown_passage", f"cites passages not retrieved: {stray}", sid))
        sources = [by_id[p] for p in cited if p in by_id]
        source_text = " ".join(p.text for p in sources)

        # 2. Hadith and quotations must come from a cited passage, not from the model.
        if _HADITH_MARKERS.search(text) and overlap(text, source_text) < 0.6:
            issues.append(Issue("unsupported_hadith", "narration not found in cited passages", sid))
        for quote in _QUOTE.findall(text):
            if overlap(quote, source_text) < 0.85:
                issues.append(
                    Issue("unsupported_quote", f"quote not in sources: “{quote[:60]}”", sid)
                )

        # 3. No ruling language outside quoted sources.
        if _RULING.search(_QUOTE.sub("", text)):
            issues.append(Issue("ruling_language", "reads like a ruling or fatwa", sid))

        if len(_WORD.findall(text)) > MAX_WORDS_PER_SENTENCE:
            issues.append(Issue("too_long", "sentence is too long", sid, "warning"))

    # 4. Occasion of revelation only from a retrieved asbab passage, with its own grading.
    occ = draft.context.occasion
    asbab = [by_id[p] for p in draft.cited("context.occasion") if p in by_id]
    asbab = [p for p in asbab if p.source_type == "asbab"]
    if occ and not asbab:
        issues.append(
            Issue(
                "occasion_without_source",
                "occasion given but no asbab passage cited",
                "context.occasion",
            )
        )
    g = draft.context.occasion_grading
    if g is not None and g not in {p.grading for p in asbab}:
        issues.append(
            Issue(
                "invented_grading",
                f"grading '{g}' does not match the cited source",
                "context.occasion",
            )
        )
    if g is not None and not occ:
        issues.append(Issue("invented_grading", "grading without an occasion", "context.occasion"))

    # 5. Plain language.
    grade = reading_grade(" ".join(t for _, t in draft.units()))
    if grade > MAX_GRADE:
        issues.append(
            Issue("reading_level", f"reading grade {grade:.1f} > {MAX_GRADE}", None, "warning")
        )

    return CheckResult(passed=not any(i.severity == "error" for i in issues), issues=issues)
