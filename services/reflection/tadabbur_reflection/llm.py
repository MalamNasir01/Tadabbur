"""LLM + embedding interfaces. NVIDIA API Catalog is OpenAI-compatible."""

import hashlib
import math
from typing import Literal, Protocol

import httpx

from .settings import Settings

InputType = Literal["passage", "query"]


class LLMClient(Protocol):
    async def complete_json(self, system: str, user: str) -> str: ...


class Embedder(Protocol):
    dims: int

    async def embed(self, texts: list[str], input_type: InputType) -> list[list[float]]: ...


class MockLLM:
    """Returns a fixed, clearly-marked JSON draft. Never used to produce publishable content."""

    async def complete_json(self, system: str, user: str) -> str:
        return (
            '{"meaning_summary": "SAMPLE — NOT SCHOLAR-REVIEWED", "context": {"period": null, '
            '"place": null, "occasion": null, "occasion_grading": null, "scene": null}, '
            '"lessons": [], "action": null, "teach_child": null, "citations": []}'
        )


class MockEmbedder:
    """Deterministic unit vectors from a hash, so retrieval tests are repeatable offline."""

    def __init__(self, dims: int) -> None:
        self.dims = dims

    async def embed(self, texts: list[str], input_type: InputType) -> list[list[float]]:
        out: list[list[float]] = []
        for t in texts:
            seed = hashlib.sha256(t.encode("utf-8")).digest()
            raw = [((seed[i % len(seed)] + i) % 255) / 255 - 0.5 for i in range(self.dims)]
            norm = math.sqrt(sum(x * x for x in raw)) or 1.0
            out.append([x / norm for x in raw])
        return out


class NvidiaLLM:
    def __init__(self, s: Settings, *, bulk: bool = False) -> None:
        self._s = s
        self._model = s.llm_model_id_bulk if bulk else s.llm_model_id

    async def complete_json(self, system: str, user: str) -> str:
        async with httpx.AsyncClient(base_url=self._s.nvidia_base_url, timeout=120) as c:
            r = await c.post(
                "/chat/completions",
                headers={"Authorization": f"Bearer {self._s.nvidia_api_key}"},
                json={
                    "model": self._model,
                    "temperature": 0.2,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": user},
                    ],
                },
            )
            r.raise_for_status()
            return str(r.json()["choices"][0]["message"]["content"])


class NvidiaEmbedder:
    def __init__(self, s: Settings) -> None:
        self._s = s
        self.dims = s.embed_dims

    async def embed(self, texts: list[str], input_type: InputType) -> list[list[float]]:
        async with httpx.AsyncClient(base_url=self._s.nvidia_base_url, timeout=60) as c:
            r = await c.post(
                "/embeddings",
                headers={"Authorization": f"Bearer {self._s.nvidia_api_key}"},
                json={"model": self._s.embed_model_id, "input": texts, "input_type": input_type},
            )
            r.raise_for_status()
            vectors = [list(map(float, d["embedding"])) for d in r.json()["data"]]
        if vectors and len(vectors[0]) != self.dims:
            raise ValueError(f"EMBED_DIMS={self.dims} but model returned {len(vectors[0])}")
        return vectors


def get_llm(s: Settings) -> LLMClient:
    return MockLLM() if s.mock_mode else NvidiaLLM(s)


def get_embedder(s: Settings) -> Embedder:
    return MockEmbedder(s.embed_dims) if s.mock_mode else NvidiaEmbedder(s)
