import math
import struct
from typing import Any
from uuid import UUID, uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from tadabbur_quran_text import tokenise
from tadabbur_speech import main as speech_main
from tadabbur_speech.engines import MockEngine
from tadabbur_speech.session import ExpectedWord, Session

FATIHA = {
    "1:2": "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ",
    "1:3": "ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ",
    "1:4": "مَـٰلِكِ يَوْمِ ٱلدِّينِ",
}


def expected() -> list[ExpectedWord]:
    out: list[ExpectedWord] = []
    for key, text in FATIHA.items():
        for pos, (raw, norm) in enumerate(zip(text.split(), tokenise(text), strict=True), 1):
            out.append(ExpectedWord(len(out), key, pos, None, raw, norm))
    return out


def tone(seconds: float, amp: int = 4000) -> bytes:
    n = int(16000 * seconds)
    return b"".join(
        struct.pack("<h", int(amp * math.sin(2 * math.pi * 440 * i / 16000))) for i in range(n)
    )


async def run(
    script: str, seconds: float, words_per_second: float = 2.0
) -> tuple[list[dict[str, Any]], Session]:
    s = Session(engine=MockEngine(script, words_per_second), expected=expected())
    events: list[dict[str, Any]] = []
    chunk = tone(0.25)
    for _ in range(int(seconds / 0.25)):
        events += await s.feed(chunk)
    events += await s.finish()
    return events, s


PLAIN = "الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين"


async def test_correct_recitation_streams_every_word_in_order() -> None:
    events, _ = await run(PLAIN, 6)
    words = [e for e in events if e["type"] == "word"]
    assert [w["index"] for w in words] == list(range(9))
    assert all(w["status"] == "correct" for w in words)
    assert events[-1]["type"] == "summary" and events[-1]["accuracy"] == 100.0


async def test_words_arrive_before_the_end() -> None:
    s = Session(engine=MockEngine(PLAIN), expected=expected())
    early: list[dict[str, Any]] = []
    for _ in range(12):  # 3 s of 9 words at 2 words/s
        early += await s.feed(tone(0.25))
    assert len([e for e in early if e["type"] == "word"]) >= 3  # live feedback, not just at the end


async def test_skipped_word_is_reported() -> None:
    events, s = await run("الحمد لله العالمين الرحمن الرحيم مالك يوم الدين", 6)
    skipped = [e for e in events if e.get("status") == "skipped"]
    assert [e["index"] for e in skipped] == [2]
    assert s.summary()["mistakes"][0]["type"] == "skipped"


async def test_wrong_word_is_reported_with_what_was_heard() -> None:
    events, _ = await run("الحمد لله رب الناس الرحمن الرحيم مالك يوم الدين", 6)
    wrong = [e for e in events if e.get("status") == "wrong"]
    assert len(wrong) == 1 and wrong[0]["index"] == 3 and wrong[0]["heard"] == "الناس"


async def test_stopping_early_is_not_counted_as_mistakes() -> None:
    events, _ = await run("الحمد لله رب العالمين", 3)
    summary = events[-1]
    assert summary["words_total"] == 4 and summary["accuracy"] == 100.0


async def test_starting_mid_range_does_not_flag_earlier_words() -> None:
    events, _ = await run("الرحمن الرحيم مالك يوم الدين", 4)
    assert not [e for e in events if e.get("status") == "skipped"]
    assert next(e["index"] for e in events if e["type"] == "word") == 4


async def test_pauses_between_ayahs_start_new_segments_without_false_flags() -> None:
    s = Session(engine=MockEngine(PLAIN, words_per_second=2), expected=expected())
    events: list[dict[str, Any]] = []
    for seconds in (2.0, 1.0, 1.5):  # 4 + 2 + 3 words, a pause after each "ayah"
        for _ in range(int(seconds / 0.25)):
            events += await s.feed(tone(0.25))
        for _ in range(3):  # 0.75 s of silence
            events += await s.feed(b"\x00\x00" * 4000)
    events += await s.finish()
    words = [e for e in events if e["type"] == "word"]
    assert all(w["status"] == "correct" for w in words), words
    assert [w["index"] for w in words] == list(range(9))


async def test_skipping_a_whole_ayah_between_pauses_is_reported() -> None:
    # Recites 1:2 and 1:4 but leaves out 1:3 (words 4-5), pausing after each ayah.
    s = Session(engine=MockEngine("الحمد لله رب العالمين مالك يوم الدين", 2), expected=expected())
    events: list[dict[str, Any]] = []
    for seconds in (2.0, 1.5):
        for _ in range(int(seconds / 0.25)):
            events += await s.feed(tone(0.25))
        for _ in range(3):
            events += await s.feed(b"\x00\x00" * 4000)
    events += await s.finish()
    skipped = sorted(e["index"] for e in events if e.get("status") == "skipped")
    assert skipped == [4, 5]
    assert not [e for e in events if e.get("status") in ("wrong", "extra")]


async def test_silence_is_not_transcribed() -> None:
    s = Session(engine=MockEngine(PLAIN), expected=expected())
    assert await s.feed(b"\x00\x00" * 16000 * 2) == []


# ---------------------------------------------------------------- WebSocket protocol


class FakeStore:
    def __init__(self) -> None:
        self.claimed: set[str] = set()
        self.saved: dict[UUID, dict[str, Any]] = {}

    async def claim(self, session_id: UUID, jti: str) -> dict[str, Any] | None:
        if jti in self.claimed:
            return None
        self.claimed.add(jti)
        return {"ayah_start_id": 2, "ayah_end_id": 4, "mode": "hidden", "user_id": uuid4()}

    async def expected_words(self, a: int, b: int) -> list[ExpectedWord]:
        return expected()

    async def save(self, session_id: UUID, summary: dict[str, Any], model_version: str) -> None:
        self.saved[session_id] = summary


def token(sid: str, jti: str = "j1", secret: str | None = None) -> str:
    import time

    return jwt.encode(
        {"sid": sid, "jti": jti, "aud": "speech", "exp": int(time.time()) + 300},
        secret or speech_main.settings.speech_token_secret,
        algorithm="HS256",
    )


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    store = FakeStore()
    speech_main.app.state.store = store
    monkeypatch.setattr(speech_main, "engine", MockEngine(PLAIN, words_per_second=4))
    return TestClient(speech_main.app)


def test_websocket_session_end_to_end_and_token_is_single_use(client: TestClient) -> None:
    sid = str(uuid4())
    with client.websocket_connect(f"/v1/recite?session_id={sid}&token={token(sid)}") as ws:
        assert ws.receive_json()["type"] == "ready"
        for _ in range(16):
            ws.send_bytes(tone(0.25))
        ws.send_json({"type": "stop"})
        msgs = []
        while True:
            m = ws.receive_json()
            msgs.append(m)
            if m["type"] == "summary":
                break
    assert msgs[-1]["accuracy"] == 100.0
    assert UUID(sid) in speech_main.app.state.store.saved
    with client.websocket_connect(f"/v1/recite?session_id={sid}&token={token(sid)}") as ws:
        assert ws.receive_json()["code"] == "token_used"


def test_websocket_rejects_bad_tokens(client: TestClient) -> None:
    sid = str(uuid4())
    for bad in (token(sid, secret="x" * 40), token(str(uuid4())), "garbage"):
        with client.websocket_connect(f"/v1/recite?session_id={sid}&token={bad}") as ws:
            assert ws.receive_json()["code"] == "unauthorized"


async def test_tashkeel_flag_marks_vowel_mistakes_only_when_enabled() -> None:
    script = "الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمُونَ الرَّحْمَنِ"  # wrong vowels on word 4 only
    on = Session(engine=MockEngine(script, 2), expected=expected(), tashkeel=True)
    off = Session(engine=MockEngine(script, 2), expected=expected(), tashkeel=False)
    for s in (on, off):
        for _ in range(12):
            await s.feed(tone(0.25))
        await s.finish()
    assert on.decided[3].status == "tashkeel"
    assert all(on.decided[i].status == "correct" for i in (0, 1, 2))
    assert off.decided[3].status == "correct"


class CountingEngine(MockEngine):
    calls = 0

    async def transcribe(self, pcm16_mono_16k: bytes) -> str:
        self.calls += 1
        return await super().transcribe(pcm16_mono_16k)


async def test_queued_frames_are_stored_without_transcribing_each_one() -> None:
    """Frames that piled up while the recogniser was busy cost one step, not one each, so a slow
    CPU step never builds a backlog (DECISIONS #69). Words still come out complete."""
    eng = CountingEngine(PLAIN)
    s = Session(engine=eng, expected=expected())
    chunk = tone(0.25)
    events: list[dict[str, Any]] = []
    for k in range(24):  # 6 s arriving in three bursts of 8 frames
        events += await s.feed(chunk, step=k % 8 == 7)
    assert eng.calls <= 3
    events += await s.finish()
    words = [e for e in events if e["type"] == "word"]
    assert [w["index"] for w in words] == list(range(9))
