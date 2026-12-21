import asyncio

import httpx
import pytest
from tadabbur_reflection.llm import FallbackLLM, GeminiLLM, LLMResult, NvidiaLLM, get_llm
from tadabbur_reflection.settings import Settings


class Fake:
    def __init__(self, model_id: str, reply: str | Exception, delay: float = 0) -> None:
        self.model_id = model_id
        self._reply = reply
        self._delay = delay
        self.calls = 0

    async def complete_json(self, system: str, user: str) -> LLMResult:
        self.calls += 1
        await asyncio.sleep(self._delay)
        if isinstance(self._reply, Exception):
            raise self._reply
        return LLMResult(self._reply, self.model_id)


def run(llm: FallbackLLM) -> LLMResult:
    return asyncio.run(llm.complete_json("s", "u"))


def test_first_model_answers() -> None:
    a, b = Fake("a", '{"ok": 1}'), Fake("b", '{"ok": 2}')
    assert run(FallbackLLM([a, b])).model_id == "a" and b.calls == 0


def test_error_falls_back() -> None:
    err = httpx.HTTPStatusError(
        "503", request=httpx.Request("POST", "x"), response=httpx.Response(503)
    )
    a, b = Fake("a", err), Fake("b", '{"ok": 2}')
    assert run(FallbackLLM([a, b])).model_id == "b"


def test_unreadable_reply_falls_back() -> None:
    a, b = Fake("a", "sorry, no JSON here"), Fake("b", '{"ok": 2}')
    assert run(FallbackLLM([a, b])).model_id == "b"


def test_slow_model_falls_back_after_the_timeout() -> None:
    a, b = Fake("a", '{"ok": 1}', delay=1.0), Fake("b", '{"ok": 2}')
    assert run(FallbackLLM([a, b], timeout_s=0.05)).model_id == "b"


def test_all_failing_raises_the_last_error() -> None:
    a, b = Fake("a", ValueError("x")), Fake("b", ValueError("y"))
    with pytest.raises(ValueError, match="y"):
        run(FallbackLLM([a, b]))


def test_questions_use_gemini_first_and_drafting_nvidia_first() -> None:
    s = Settings(mock_mode=False, nvidia_api_key="n", gemini_api_key="g")
    fast, batch = get_llm(s, fast=True), get_llm(s)
    assert isinstance(fast, FallbackLLM) and isinstance(fast._models[0], GeminiLLM)
    assert isinstance(batch, FallbackLLM) and isinstance(batch._models[0], NvidiaLLM)


def test_one_key_means_one_model() -> None:
    assert isinstance(get_llm(Settings(mock_mode=False, nvidia_api_key="n"), fast=True), NvidiaLLM)
    assert isinstance(get_llm(Settings(mock_mode=False, gemini_api_key="g")), GeminiLLM)
