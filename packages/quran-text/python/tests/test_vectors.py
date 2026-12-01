import json
from pathlib import Path

import pytest
from tadabbur_quran_text import normalise, tokenise

VECTORS = json.loads(
    (Path(__file__).parents[2] / "test-vectors" / "normalise.json").read_text("utf-8")
)["cases"]


@pytest.mark.parametrize("case", VECTORS, ids=[c["name"] for c in VECTORS])
def test_shared_vectors(case: dict[str, object]) -> None:
    assert (
        normalise(str(case["input"]), strip_tashkeel=bool(case["strip_tashkeel"]))
        == case["expected"]
    )


def test_tokenise_empty() -> None:
    assert tokenise("   ") == []
