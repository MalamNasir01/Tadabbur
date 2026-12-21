"""The Quran assistant's answer rules, with retrieval stubbed (no database needed)."""

import json
from typing import Any

import pytest
from tadabbur_reflection import qa
from tadabbur_reflection.llm import LLMResult, MockEmbedder, MockLLM
from tadabbur_reflection.schema import Passage

EMB = MockEmbedder(16)
PASSAGES = [
    Passage(
        id=7,
        source_type="tafsir",
        source_name="Tafsir al-Baghawi (Ma'alim al-Tanzil)",
        text="قوله تعالى استعينوا بالصبر والصلاة",
        ref="Tafsir al-Baghawi 2:153",
        verse_key="2:153",
        translation="O you who have believed, seek help through patience and prayer.",
    ),
    Passage(
        id=9,
        source_type="tafsir",
        source_name="Tafsir al-Baghawi (Ma'alim al-Tanzil)",
        text="والعصر إن الإنسان لفي خسر",
        ref="Tafsir al-Baghawi 103:3",
        verse_key="103:3",
        translation="Except for those who have believed and done righteous deeds…",
    ),
]


class Fixed:
    model_id = "fixed"

    def __init__(self, out: dict[str, Any]) -> None:
        self.out = out
        self.calls = 0

    async def complete_json(self, system: str, user: str) -> LLMResult:
        self.calls += 1
        assert "ayah" in user and "translation" in user  # the model sees refs + translations
        return LLMResult(json.dumps(self.out), self.model_id)


@pytest.fixture(autouse=True)
def _stub_retrieval(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake(*_: Any, **__: Any) -> list[Passage]:
        return PASSAGES

    monkeypatch.setattr(qa, "retrieve_quran", fake)


async def ask(llm: Any, q: str = "What does the Quran say about patience?") -> qa.Answer:
    return await qa.ask_quran(None, llm, EMB, question=q, allow_sample=False)  # type: ignore[arg-type]


async def test_answer_lists_the_ayahs_it_relied_on() -> None:
    a = await ask(
        Fixed(
            {
                "refused": False,
                "answer": "Seek help through patience and prayer (2:153), as in 103:3.",
                "passage_ids": [7, 7],
            }
        )
    )
    assert not a.refused and a.ayahs == ["2:153", "103:3"]  # relied on, then named


@pytest.mark.parametrize("q", ["How should I treat my parents?", "How can I be more patient?"])
async def test_how_to_questions_are_guidance_not_rulings(q: str) -> None:
    llm = Fixed({"refused": False, "answer": "Be patient (2:153).", "passage_ids": [7]})
    a = await ask(llm, q)
    assert not a.refused and llm.calls == 1


@pytest.mark.parametrize(
    "q", ["Can I pray sitting down?", "Should I fast today?", "Is it ok to skip?"]
)
async def test_verdict_questions_are_refused(q: str) -> None:
    a = await ask(Fixed({}), q)
    assert a.refused and a.refused_reason == "ruling"


async def test_ruling_questions_never_reach_the_model() -> None:
    llm = Fixed({})
    a = await ask(llm, "Is music haram?")
    assert a.refused and a.refused_reason == "ruling" and llm.calls == 0
    assert a.answer == qa.QURAN_REFUSAL


@pytest.mark.parametrize(
    ("out", "reason"),
    [
        ({"refused": False, "answer": "Be patient.", "passage_ids": []}, "no_citation"),
        ({"refused": False, "answer": "See (3:200).", "passage_ids": [7]}, "unsupported_reference"),
        (
            {"refused": False, "answer": "It is haram to give up.", "passage_ids": [7]},
            "ruling_language",
        ),
        ({"refused": False, "answer": "word " * 151, "passage_ids": [7]}, "too_long"),
        ({"refused": True, "answer": None, "passage_ids": []}, "model_refused"),
    ],
)
async def test_unsafe_answers_become_the_refusal(out: dict[str, Any], reason: str) -> None:
    a = await ask(Fixed(out))
    assert a.refused and a.refused_reason == reason and a.answer == qa.QURAN_REFUSAL


async def test_mock_mode_answers_from_the_first_passage() -> None:
    a = await ask(MockLLM())
    assert not a.refused and a.ayahs == ["2:153"]


async def test_embedding_outage_does_not_break_questions() -> None:
    """When NVIDIA's embedding endpoint fails, retrieval gets no vector (keyword search) instead
    of an error that would fail the whole question."""
    import httpx
    from tadabbur_reflection.retrieval import _query_vector

    class Down:
        dims = 16

        async def embed(self, texts: list[str], input_type: str) -> list[list[float]]:
            raise httpx.ConnectError("down")

    assert await _query_vector(Down(), "patience") is None  # type: ignore[arg-type]
    assert (await _query_vector(EMB, "patience") or "").startswith("[")
