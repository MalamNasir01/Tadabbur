"""The automatic checks are the last line of defence before a reviewer sees a draft, so each
rule gets its own failing example."""

from typing import Any

from tadabbur_reflection.checks import check_draft, overlap, reading_grade
from tadabbur_reflection.schema import Draft, Passage

TRANSLATION = Passage(
    id=1,
    source_type="translation",
    source_name="Saheeh International",
    text="It is You we worship and You we ask for help.",
)
HADITH = Passage(
    id=2,
    source_type="hadith",
    source_name="TEST hadith collection",
    grading="sahih",
    text="The Prophet said: supplicate to Allah and ask Him for help in every matter.",
)
ASBAB = Passage(
    id=3,
    source_type="asbab",
    source_name="TEST asbab",
    grading="hasan",
    text="This was revealed when the companions asked about seeking help.",
)
ALL = [TRANSLATION, HADITH, ASBAB]


def draft(**over: Any) -> Draft:
    base: dict[str, Any] = {
        "meaning_summary": "We worship Allah alone and ask Him alone for help.",
        "context": {
            "period": "Makkan",
            "place": None,
            "occasion": None,
            "occasion_grading": None,
            "scene": None,
        },
        "lessons": ["Worship is for Allah alone.", "Help is sought from Allah alone."],
        "action": "Before one task each day, ask Allah for help.",
        "teach_child": "We ask only Allah to help us.",
        "citations": [
            {"sentence_id": s, "passage_ids": [1]}
            for s in ("meaning_summary", "lessons.0", "lessons.1", "action", "teach_child")
        ],
    }
    base.update(over)
    return Draft.model_validate(base)


def codes(d: Draft, passages: list[Passage] = ALL) -> set[str]:
    return {i.code for i in check_draft(d, passages).issues}


def test_clean_draft_passes() -> None:
    r = check_draft(draft(), ALL)
    assert r.passed, r.issues


def test_every_sentence_needs_a_citation() -> None:
    d = draft(citations=[{"sentence_id": "meaning_summary", "passage_ids": [1]}])
    assert "no_citation" in codes(d)


def test_citing_a_passage_that_was_not_retrieved_fails() -> None:
    d = draft()
    d.citations[0].passage_ids = [999]
    assert "unknown_passage" in codes(d)


def test_invented_hadith_is_caught() -> None:
    d = draft(
        lessons=[
            "The Prophet said that whoever reads this daily will enter Paradise.",
            "Help is sought from Allah alone.",
        ]
    )
    assert "unsupported_hadith" in codes(d)


def test_hadith_found_in_a_cited_passage_is_allowed() -> None:
    d = draft(
        lessons=[
            "The Prophet said: supplicate to Allah and ask Him for help in every matter.",
            "Help is sought from Allah alone.",
        ]
    )
    d.citations[1].passage_ids = [2]
    assert "unsupported_hadith" not in codes(d)


def test_quote_not_in_sources_is_caught() -> None:
    d = draft(meaning_summary='Scholars say "this ayah is the heart of the whole Quran".')
    assert "unsupported_quote" in codes(d)


def test_ruling_language_is_caught() -> None:
    d = draft(action="It is obligatory for you to pray extra prayers tonight.")
    assert "ruling_language" in codes(d)
    d2 = draft(action="You must fast every Monday.")
    assert "ruling_language" in codes(d2)


def test_occasion_needs_an_asbab_passage() -> None:
    ctx = {
        "period": None,
        "place": None,
        "occasion": "It was revealed during a battle.",
        "occasion_grading": None,
        "scene": None,
    }
    d = draft(
        context=ctx,
        citations=[*draft().citations, {"sentence_id": "context.occasion", "passage_ids": [1]}],
    )
    assert "occasion_without_source" in codes(d)


def test_grading_must_match_the_source() -> None:
    ctx = {
        "period": None,
        "place": None,
        "occasion": "Revealed when companions asked about help.",
        "occasion_grading": "sahih",
        "scene": None,
    }
    d = draft(
        context=ctx,
        citations=[*draft().citations, {"sentence_id": "context.occasion", "passage_ids": [3]}],
    )
    assert "invented_grading" in codes(d)  # source says hasan
    ctx["occasion_grading"] = "hasan"
    d2 = draft(
        context=ctx,
        citations=[*draft().citations, {"sentence_id": "context.occasion", "passage_ids": [3]}],
    )
    assert "invented_grading" not in codes(d2)


def test_hard_language_is_a_warning_not_a_failure() -> None:
    long = (
        "Notwithstanding multifarious epistemological considerations, contemporaneous "
        "interpretative methodologies necessitate comprehensive hermeneutical contextualisation."
    )
    r = check_draft(draft(meaning_summary=long), ALL)
    assert any(i.code == "reading_level" and i.severity == "warning" for i in r.issues)


def test_helpers() -> None:
    assert overlap("ask Allah for help", "You we ask for help, Allah") == 1.0
    assert reading_grade("We ask Allah. He helps us.") < 5


def test_citing_a_label_like_period_is_only_a_warning() -> None:
    d = draft(citations=[*draft().citations, {"sentence_id": "context.period", "passage_ids": [1]}])
    r = check_draft(d, ALL)
    assert r.passed and any(
        i.code == "unknown_sentence" and i.severity == "warning" for i in r.issues
    )
