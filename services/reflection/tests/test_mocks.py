import json
import math

from tadabbur_reflection.llm import MockEmbedder, MockLLM, get_embedder, get_llm
from tadabbur_reflection.settings import Settings


async def test_mock_llm_returns_valid_json_marked_sample() -> None:
    body = json.loads(await MockLLM().complete_json("s", "u"))
    assert body["meaning_summary"].startswith("SAMPLE")
    assert body["context"]["occasion"] is None


async def test_mock_embedder_is_deterministic_unit_length() -> None:
    e = MockEmbedder(dims=16)
    a, b = await e.embed(["x", "x"], "passage")
    assert a == b
    assert math.isclose(sum(v * v for v in a), 1.0, rel_tol=1e-6)


def test_factories_use_mocks_in_mock_mode() -> None:
    s = Settings(mock_mode=True)
    assert isinstance(get_llm(s), MockLLM)
    assert isinstance(get_embedder(s), MockEmbedder)
