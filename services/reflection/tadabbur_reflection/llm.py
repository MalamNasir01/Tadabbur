"""LLM + embedding interfaces. The NVIDIA API Catalog and Google Gemini are OpenAI-compatible."""

import asyncio
import hashlib
import json
import logging
import math
from dataclasses import dataclass
from typing import Any, Literal, Protocol

import httpx

from .settings import Settings

log = logging.getLogger(__name__)

RETRY_STATUS = {429, 500, 502, 503, 504}


async def post_with_backoff(
    c: httpx.AsyncClient, path: str, *, attempts: int = 6, base_s: float = 5.0, **kw: Any
) -> httpx.Response:
    """NVIDIA's free endpoints rate-limit (429) and sometimes 502. Wait and retry (Retry-After if
    given, else 5, 10, 20, 40, 80 s) instead of failing a long batch job halfway."""
    for i in range(attempts):
        r = await c.post(path, **kw)
        if r.status_code not in RETRY_STATUS or i == attempts - 1:
            return r
        wait = r.headers.get("retry-after")
        await asyncio.sleep(float(wait) if wait and wait.isdigit() else base_s * 2**i)
    return r


InputType = Literal["passage", "query"]


@dataclass(frozen=True)
class LLMResult:
    text: str
    model_id: str
    tokens_in: int = 0
    tokens_out: int = 0


class LLMClient(Protocol):
    model_id: str

    async def complete_json(self, system: str, user: str) -> LLMResult: ...


class Embedder(Protocol):
    dims: int

    async def embed(self, texts: list[str], input_type: InputType) -> list[list[float]]: ...


class MockLLM:
    """Deterministic stand-in. It only restates the first passage it was given, labels everything
    SAMPLE, and cites correctly, so the pipeline and its checks can be tested offline."""

    model_id = "mock"

    async def complete_json(self, system: str, user: str) -> LLMResult:
        req: dict[str, Any] = json.loads(user)
        passages: list[dict[str, Any]] = req.get("passages", [])
        if "question" in req:
            if not passages:
                return LLMResult(
                    json.dumps({"refused": True, "answer": None, "passage_ids": []}), self.model_id
                )
            p = passages[0]
            answer = f"SAMPLE answer. The source says: {p['text'][:300]}"
            return LLMResult(
                json.dumps({"refused": False, "answer": answer, "passage_ids": [p["id"]]}),
                self.model_id,
            )
        if not passages:
            return LLMResult("{}", self.model_id)
        pid = passages[0]["id"]
        ref = passages[0].get("ref") or "the source"
        draft = {
            "meaning_summary": f"SAMPLE draft. This ayah is explained in {ref}.",
            "context": {
                "period": None,
                "place": None,
                "occasion": None,
                "occasion_grading": None,
                "scene": None,
            },
            "lessons": [f"SAMPLE lesson one from {ref}.", f"SAMPLE lesson two from {ref}."],
            "action": "SAMPLE action: read this ayah again slowly today.",
            "teach_child": "SAMPLE: this ayah teaches us something good.",
            "citations": [
                {"sentence_id": s, "passage_ids": [pid]}
                for s in ("meaning_summary", "lessons.0", "lessons.1", "action", "teach_child")
            ],
        }
        return LLMResult(json.dumps(draft), self.model_id)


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
        self.model_id = s.llm_model_id_bulk if bulk else s.llm_model_id

    async def complete_json(self, system: str, user: str) -> LLMResult:
        async with httpx.AsyncClient(base_url=self._s.nvidia_base_url, timeout=180) as c:
            r = await post_with_backoff(
                c,
                "/chat/completions",
                headers={"Authorization": f"Bearer {self._s.nvidia_api_key}"},
                json={
                    "model": self.model_id,
                    "temperature": 0.2,
                    "max_tokens": self._s.llm_max_tokens,
                    "chat_template_kwargs": {"enable_thinking": self._s.llm_thinking},
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": user},
                    ],
                },
            )
            r.raise_for_status()
            body = r.json()
        usage = body.get("usage") or {}
        return LLMResult(
            text=str(body["choices"][0]["message"]["content"]),
            model_id=self.model_id,
            tokens_in=int(usage.get("prompt_tokens", 0)),
            tokens_out=int(usage.get("completion_tokens", 0)),
        )


class NvidiaEmbedder:
    def __init__(self, s: Settings) -> None:
        self._s = s
        self.dims = s.embed_dims

    async def embed(self, texts: list[str], input_type: InputType) -> list[list[float]]:
        async with httpx.AsyncClient(base_url=self._s.nvidia_base_url, timeout=60) as c:
            r = await post_with_backoff(
                c,
                "/embeddings",
                headers={"Authorization": f"Bearer {self._s.nvidia_api_key}"},
                json={
                    "model": self._s.embed_model_id,
                    "input": texts,
                    "input_type": input_type,
                    "encoding_format": "float",
                },
            )
            r.raise_for_status()
            vectors = [list(map(float, d["embedding"])) for d in r.json()["data"]]
        if vectors and len(vectors[0]) != self.dims:
            raise ValueError(f"EMBED_DIMS={self.dims} but model returned {len(vectors[0])}")
        return vectors


class GeminiLLM:
    """Google Gemini through its OpenAI-compatible endpoint (AI Studio key)."""

    def __init__(self, s: Settings) -> None:
        self._s = s
        self.model_id = s.gemini_model_id

    async def complete_json(self, system: str, user: str) -> LLMResult:
        async with httpx.AsyncClient(base_url=self._s.gemini_base_url, timeout=120) as c:
            r = await post_with_backoff(
                c,
                "/chat/completions",
                attempts=3,
                base_s=2.0,
                headers={"Authorization": f"Bearer {self._s.gemini_api_key}"},
                json={
                    "model": self.model_id,
                    "temperature": 0.2,
                    "max_tokens": self._s.llm_max_tokens,
                    "reasoning_effort": "low",  # JSON from given passages needs little thinking
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": user},
                    ],
                },
            )
            r.raise_for_status()
            body = r.json()
        usage = body.get("usage") or {}
        return LLMResult(
            text=str(body["choices"][0]["message"]["content"]),
            model_id=self.model_id,
            tokens_in=int(usage.get("prompt_tokens", 0)),
            tokens_out=int(usage.get("completion_tokens", 0)),
        )


class FallbackLLM:
    """Try the first model; if it fails, returns no JSON, or takes longer than `timeout_s`,
    use the next. The same prompt and the same checks apply whichever model answers."""

    def __init__(self, models: list[LLMClient], timeout_s: float | None = None) -> None:
        self._models = models
        self._timeout = timeout_s
        self.model_id = models[0].model_id

    async def complete_json(self, system: str, user: str) -> LLMResult:
        last: Exception | None = None
        for i, m in enumerate(self._models):
            is_last = i == len(self._models) - 1
            try:
                coro = m.complete_json(system, user)
                res = await (
                    coro if is_last or not self._timeout else asyncio.wait_for(coro, self._timeout)
                )
                parse_json(res.text)  # an unreadable reply counts as a failure
                return res
            except (httpx.HTTPError, TimeoutError, ValueError, KeyError) as e:
                last = e
                if not is_last:
                    log.warning(
                        "%s failed (%s); trying %s",
                        m.model_id,
                        type(e).__name__,
                        self._models[i + 1].model_id,
                    )
        assert last is not None
        raise last


def get_llm(s: Settings, *, bulk: bool = False, fast: bool = False) -> LLMClient:
    """`fast`: answering a person who is waiting (questions). Gemini first when configured,
    because it answers in seconds; NVIDIA second. Drafting (batch) keeps NVIDIA first."""
    if s.mock_mode:
        return MockLLM()
    nvidia: list[LLMClient] = [NvidiaLLM(s, bulk=bulk)] if s.nvidia_api_key else []
    gemini: list[LLMClient] = [GeminiLLM(s)] if s.gemini_api_key else []
    models = gemini + nvidia if fast else nvidia + gemini
    if len(models) == 1:
        return models[0]
    return FallbackLLM(models, timeout_s=s.llm_fallback_after_s if fast else None)


def get_embedder(s: Settings) -> Embedder:
    return MockEmbedder(s.embed_dims) if s.mock_mode else NvidiaEmbedder(s)


def parse_json(text: str) -> dict[str, Any]:
    """Models sometimes wrap JSON in prose or code fences; take the outermost object."""
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("no JSON object in model output")
    data: dict[str, Any] = json.loads(text[start : end + 1])
    return data
