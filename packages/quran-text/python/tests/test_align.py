import json
from pathlib import Path

import pytest
from tadabbur_quran_text import accuracy, align, similarity

CASES = json.loads(
    (Path(__file__).parents[2] / "test-vectors" / "alignment.json").read_text("utf-8")
)["cases"]


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_shared_alignment_vectors(case: dict) -> None:  # type: ignore[type-arg]
    ops = align(case["expected"], case["heard"], final=case["final"])
    assert [o.status for o in ops] == case["statuses"]
    assert [[o.expected, o.heard] for o in ops] == case["pairs"]
    assert accuracy(ops) == case["accuracy"]


def test_similarity_ignores_alef() -> None:
    assert similarity("العلمين", "العالمين") == 1.0
    assert similarity("الحمد", "الناس") < 0.6
