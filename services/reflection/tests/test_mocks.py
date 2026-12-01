import json
import math

import pytest
from tadabbur_reflection.llm import MockEmbedder, MockLLM, get_embedder, get_llm, parse_json
from tadabbur_reflection.settings import Settings


async def test_mock_llm_drafts_from_given_passage_and_marks_sample() -> None:
    user = json.dumps(
        {"ayah": "1:1", "passages": [{"id": 7, "ref": "Al-Fatihah 1:1", "text": "x"}]}
    )
    body = json.loads((await MockLLM().complete_json("s", user)).text)
    assert body["meaning_summary"].startswith("SAMPLE")
    assert body["context"]["occasion"] is None
    assert all(c["passage_ids"] == [7] for c in body["citations"])


async def test_mock_embedder_is_deterministic_unit_length() -> None:
    e = MockEmbedder(dims=16)
    a, b = await e.embed(["x", "x"], "passage")
    assert a == b
    assert math.isclose(sum(v * v for v in a), 1.0, rel_tol=1e-6)


def test_factories_use_mocks_in_mock_mode() -> None:
    s = Settings(mock_mode=True)
    assert isinstance(get_llm(s), MockLLM)
    assert isinstance(get_embedder(s), MockEmbedder)


def test_parse_json_tolerates_fences() -> None:
    assert parse_json('```json\n{"a": 1}\n```') == {"a": 1}
    with pytest.raises(ValueError):
        parse_json("no json here")


def test_prod_refuses_sample_sources_and_mocks() -> None:
    with pytest.raises(RuntimeError):
        Settings(
            app_env="prod", mock_mode=False, nvidia_api_key="k", internal_token="t"
        ).assert_safe()
    with pytest.raises(RuntimeError):
        Settings(mock_mode=False, nvidia_api_key="").assert_safe()
