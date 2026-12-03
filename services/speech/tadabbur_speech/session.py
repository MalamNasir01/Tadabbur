"""One recitation session: audio in, word events out (§11.1). Pure logic, no network, so it is
tested directly. Audio lives only in memory and is dropped when the session ends (§5.4)."""

import math
import time
from dataclasses import dataclass, field
from typing import Any, Literal

from tadabbur_quran_text import align_tokens, locate_start, same_vowels, tokenise

from .engines import SAMPLE_RATE, ASREngine

BYTES_PER_SEC = 2 * SAMPLE_RATE
STEP_SEC = 1.0  # re-transcribe after this much new audio
MIN_SEGMENT_SEC = 2.5  # close a segment at the first pause after this much audio…
MAX_SEGMENT_SEC = 28.0  # …or here at the latest (Whisper's window is 30 s).
# Short segments matter: Whisper drops earlier speech when re-reading long audio with pauses.
PAUSE_SEC = (
    0.3  # measured ayah-end pauses are 0.3-0.5 s; breath cuts are made safe by the rules below
)
FRAGMENT_CHARS = 2  # heard words this short are ASR fragments, never reported as mistakes
PAUSE_RATIO = 0.35  # a pause is quieter than 35% of this segment's typical speech (reverb tails)
LOOKAHEAD = 20  # expected words considered beyond what has been heard
RELOCATE_SPAN = 60  # how far ahead a new segment may find its start
SPEECH_RMS = 300  # simple energy gate; Silero VAD replaces this on the GPU image (DECISIONS)


@dataclass(frozen=True)
class ExpectedWord:
    index: int
    verse_key: str
    position: int  # 1-based position within the ayah (Quran Foundation word position)
    word_id: int | None
    text_uthmani: str
    normalised: str


@dataclass
class Decided:
    status: Literal["correct", "wrong", "skipped", "tashkeel"]
    heard: str | None
    confidence: float


@dataclass
class Session:
    engine: ASREngine
    expected: list[ExpectedWord]
    mode: Literal["hidden", "follow"] = "hidden"
    step_sec: float = STEP_SEC
    tashkeel: bool = False  # phase 2: flag vowel-mark mistakes (off: engines aren't reliable yet)
    started: float = field(default_factory=time.monotonic)
    decided: dict[int, Decided] = field(default_factory=dict)
    extras: list[dict[str, Any]] = field(default_factory=list)
    latencies_ms: list[float] = field(default_factory=list)
    _audio: bytearray = field(default_factory=bytearray)
    _since_step: int = 0
    _seg_start: int = 0  # expected index where the current audio segment begins
    _located: bool = False
    _last_chunk_at: float = 0.0
    _spoke: bool = False  # speech heard in the current segment
    _speech_rms: list[float] = field(default_factory=list)
    _seen_correct: set[int] = field(default_factory=set)  # heard correctly at least once

    def _t_ms(self) -> int:
        return int((time.monotonic() - self.started) * 1000)

    async def feed(self, pcm: bytes, *, step: bool = True) -> list[dict[str, Any]]:
        """Add ~250 ms of 16 kHz mono PCM16; returns any events that became certain.

        `step=False` only stores the audio (segments still close at pauses): the server passes
        it for frames that queued up while the recogniser was busy, so only the newest audio is
        transcribed and a slow step never builds a backlog."""
        self._audio += pcm
        self._since_step += len(pcm)
        self._last_chunk_at = time.monotonic()
        n = len(self._audio)
        # Reciters pause at ayah ends: closing segments there keeps each one short and never
        # splits a word. Checked on every chunk so a short pause isn't missed.
        level = _rms(pcm)
        if self._spoke and (
            n >= MAX_SEGMENT_SEC * BYTES_PER_SEC
            or (n >= MIN_SEGMENT_SEC * BYTES_PER_SEC and self._paused())
        ):
            return await self._close_segment()
        if level >= SPEECH_RMS:
            self._spoke = True
            self._speech_rms.append(level)
        if not step or self._since_step < self.step_sec * BYTES_PER_SEC or not self._spoke:
            if not self._spoke and n > 2 * BYTES_PER_SEC:
                self._audio = self._audio[-BYTES_PER_SEC:]  # drop leading silence
            return []
        self._since_step = 0
        return await self._step(final=False)

    async def finish(self) -> list[dict[str, Any]]:
        events = await self._step(final=True) if self._audio else []
        self._audio.clear()  # nothing is kept unless the user opted in to saving audio
        return [*events, self.summary()]

    async def _close_segment(self) -> list[dict[str, Any]]:
        events = await self._step(final=True)
        self._seg_start = self._frontier()
        self._located = False
        self._audio.clear()
        self._since_step = 0
        self._spoke = False
        self._speech_rms.clear()
        return events

    def _mark_jumped(self, start: int, end: int) -> list[dict[str, Any]]:
        """A later segment that convincingly starts `end - start` words ahead means the reciter
        skipped those words. Not on the first segment (starting mid-range is fine), not for a
        single word (Whisper often clips a clip's first word), never for words heard correctly."""
        if not self.decided or end - start < 2:
            return []
        events = []
        for i in range(start, end):
            if i not in self.decided and i not in self._seen_correct:
                self.decided[i] = Decided("skipped", None, 0.0)
                events.append(self._word_event(self.expected[i]))
        return events

    def _paused(self) -> bool:
        """The last PAUSE_SEC is clearly quieter than this segment's speech."""
        if not self._speech_rms:
            return False
        typical = sorted(self._speech_rms)[len(self._speech_rms) // 2]
        n = int(PAUSE_SEC * BYTES_PER_SEC) // 2 * 2
        return _rms(bytes(self._audio[-n:])) < max(SPEECH_RMS, PAUSE_RATIO * typical)

    def _frontier(self) -> int:
        return max(self.decided, default=self._seg_start - 1) + 1

    async def _step(self, *, final: bool) -> list[dict[str, Any]]:
        heard_text = await self.engine.transcribe(bytes(self._audio))
        heard = _norm_tokens(heard_text)
        heard_raw = heard_text.split()  # same word boundaries, vowel marks kept
        if not heard:
            return []
        exp_tokens = [w.normalised for w in self.expected]
        if not self._located:
            # Each new segment finds its own start (the reciter may begin mid-range, and a
            # forced cut may leave the recogniser ahead of the last confirmed word).
            ahead = exp_tokens[self._seg_start : self._seg_start + RELOCATE_SPAN]
            jump = locate_start(ahead, heard)
            gap_events = self._mark_jumped(self._seg_start, self._seg_start + jump)
            self._seg_start += jump
            self._located = True
        else:
            gap_events = []
        window = self.expected[self._seg_start : self._seg_start + len(heard) + LOOKAHEAD]
        # Ending early is not a mistake: unrecited words stay pending even on finish.
        ops = align_tokens([w.normalised for w in window], heard, final=False)

        # Decision rules (prefer missing a mistake over flagging a correct word, §11.1):
        # - a word is certain once a later word has been heard (or the segment/session ends);
        # - "skipped" and "wrong" also need a later word recited CORRECTLY (bracketed), except
        #   when the session ends (a trailing "wrong" is usually a phantom word in silence);
        # - "extra" only between matched words, and only beyond words already decided (the
        #   transcript is re-read every step, so earlier words must not be counted twice);
        #   trailing extras (often phantom words in silence) are never reported.
        last_heard = max((o.heard for o in ops if o.heard is not None), default=-1)
        settled = [
            o
            for o in ops
            if final
            or (o.heard is not None and o.heard < last_heard)
            or (o.heard is None and o.status != "pending")
        ]
        anchor = max(
            (
                o.heard
                for o in ops
                if o.heard is not None
                and o.expected is not None
                and window[o.expected].index in self.decided
            ),
            default=-1,
        )
        matched = [k for k, o in enumerate(ops) if o.status in ("correct", "wrong")]
        last_match_pos = matched[-1] if matched else -1

        def correct_after(pos: int) -> bool:
            return any(
                o.status == "correct" and (final or (o.heard is not None and o.heard < last_heard))
                for o in ops[pos + 1 :]
            )

        events: list[dict[str, Any]] = list(gap_events)
        settled_ids = {id(o) for o in settled}
        for o in ops:  # remember every word heard correctly, settled or not
            if o.status == "correct" and o.expected is not None:
                self._seen_correct.add(window[o.expected].index)
        for pos, o in enumerate(ops):
            if o.status == "pending" or id(o) not in settled_ids:
                continue
            if o.status == "extra":
                if (
                    o.heard is None
                    or len(heard[o.heard]) <= FRAGMENT_CHARS
                    or o.heard <= anchor
                    or pos > last_match_pos
                    or not correct_after(pos)
                ):
                    continue
                key = (self._seg_start, o.heard)
                if key in {(e["_seg"], e["_h"]) for e in self.extras}:
                    continue
                ev = {
                    "type": "word",
                    "status": "extra",
                    "index": None,
                    "heard": heard[o.heard],
                    "expected": None,
                    "confidence": 1.0,
                    "t_ms": self._t_ms(),
                    "_seg": self._seg_start,
                    "_h": o.heard,
                }
                self.extras.append(ev)
                events.append({k: v for k, v in ev.items() if not k.startswith("_")})
                continue
            assert o.expected is not None
            w = window[o.expected]
            if w.index in self.decided:
                continue
            if o.status == "skipped" and (
                not correct_after(pos)
                # Whisper sometimes drops the start of a re-read buffer: a "skip" before the
                # first matched word, or of a word already heard correctly, is not a mistake.
                or (matched and pos < matched[0])
                or w.index in self._seen_correct
            ):
                continue
            if o.status == "wrong" and (
                not correct_after(pos)  # trailing "wrong" is usually a phantom word
                or (o.heard is not None and len(heard[o.heard]) <= FRAGMENT_CHARS)
            ):
                continue
            status: Literal["correct", "wrong", "skipped", "tashkeel"] = o.status
            if (
                self.tashkeel
                and status == "correct"
                and o.heard is not None
                and len(heard_raw) == len(heard)
                and not same_vowels(w.text_uthmani, heard_raw[o.heard])
            ):
                status = "tashkeel"
            self.decided[w.index] = Decided(
                status,
                heard_raw[o.heard]
                if status == "tashkeel" and o.heard is not None
                else (heard[o.heard] if o.heard is not None else None),
                o.similarity,
            )
            self.latencies_ms.append((time.monotonic() - self._last_chunk_at) * 1000)
            events.append(self._word_event(w))
        if events and self.mode == "follow":
            events.append(
                {"type": "position", "verse_key": self.expected[self._frontier() - 1].verse_key}
            )
        return events

    def _word_event(self, w: ExpectedWord) -> dict[str, Any]:
        d = self.decided[w.index]
        return {
            "type": "word",
            "index": w.index,
            "verse_key": w.verse_key,
            "position": w.position,
            "status": d.status,
            "heard": d.heard,
            "expected": w.text_uthmani,
            "confidence": round(d.confidence, 3),
            "t_ms": self._t_ms(),
        }

    def summary(self) -> dict[str, Any]:
        total = len(self.decided)
        correct = sum(d.status == "correct" for d in self.decided.values())
        mistakes = [
            {
                "index": i,
                "verse_key": self.expected[i].verse_key,
                "position": self.expected[i].position,
                "word_id": self.expected[i].word_id,
                "type": d.status,
                "heard": d.heard,
                "expected": self.expected[i].text_uthmani,
                "confidence": round(d.confidence, 3),
            }
            for i, d in sorted(self.decided.items())
            if d.status != "correct"
        ] + [
            {
                "index": None,
                "verse_key": None,
                "position": None,
                "word_id": None,
                "type": "extra",
                "heard": e["heard"],
                "expected": None,
                "confidence": 1.0,
            }
            for e in self.extras
        ]
        per_ayah: dict[str, dict[str, int]] = {}
        for i, d in self.decided.items():
            a = per_ayah.setdefault(self.expected[i].verse_key, {"total": 0, "correct": 0})
            a["total"] += 1
            a["correct"] += d.status == "correct"
        return {
            "type": "summary",
            "per_ayah": per_ayah,  # feeds the revision queue (SM-2)
            "accuracy": round(100 * correct / total, 1) if total else 0.0,
            "words_total": total,
            "words_correct": correct,
            "mistakes": mistakes,
            "latency_ms_p50": _pct(self.latencies_ms, 50),
            "latency_ms_p95": _pct(self.latencies_ms, 95),
        }


def _norm_tokens(text: str) -> list[str]:
    return tokenise(text)


def _has_speech(pcm: bytearray | bytes) -> bool:
    if len(pcm) < 2:
        return False
    tail = memoryview(pcm)[-BYTES_PER_SEC:]  # the last second
    n = len(tail) // 2
    total = 0
    for i in range(0, n, 8):  # sample every 8th value: cheap and good enough for a gate
        v = int.from_bytes(tail[2 * i : 2 * i + 2], "little", signed=True)
        total += v * v
    return math.sqrt(total / max(1, n // 8)) >= SPEECH_RMS


def _rms(pcm: bytes | bytearray) -> float:
    count = len(pcm) // 2
    if not count:
        return 0.0
    view = memoryview(pcm)
    total = sum(
        int.from_bytes(view[2 * i : 2 * i + 2], "little", signed=True) ** 2
        for i in range(0, count, 8)
    )
    return math.sqrt(total / max(1, (count + 7) // 8))


def _is_quiet(pcm: bytearray | bytes, seconds: float) -> bool:
    """True when the last `seconds` of audio are below the speech threshold (a pause)."""
    n = int(seconds * BYTES_PER_SEC) // 2 * 2
    if len(pcm) < n or n == 0:
        return False
    tail = memoryview(pcm)[-n:]
    count = n // 2
    total = sum(
        int.from_bytes(tail[2 * i : 2 * i + 2], "little", signed=True) ** 2
        for i in range(0, count, 8)
    )
    return math.sqrt(total / max(1, count // 8)) < SPEECH_RMS


def _pct(values: list[float], p: int) -> float | None:
    if not values:
        return None
    s = sorted(values)
    return round(s[min(len(s) - 1, round(p / 100 * (len(s) - 1)))], 1)
