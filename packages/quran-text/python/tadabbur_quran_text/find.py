"""Recite to find (the Quran assistant): which ayahs is someone reciting, anywhere in the Quran?

The whole Quran is one long word sequence, so recitation that runs over the end of an ayah still
matches. Two steps:

1. Candidates: every heard word pair (and rare single word) votes for an offset in the sequence
   where it occurs. Word pairs are strong evidence; common words like "الله" are ignored alone.
2. Check: each top offset is scored word by word with the same fuzzy `similarity` used for
   recitation feedback, so a few mis-heard words don't lose the match.

Server-side only (speech service). Prefers saying "not sure" over naming the wrong ayah.
"""

import math
from collections import defaultdict
from dataclasses import dataclass

from .align import similarity

MIN_WORDS = 3  # fewer heard words than this can't identify an ayah
MIN_SCORE = 0.6  # average word similarity needed to report a match
RARE = 40  # a single word counts as evidence only if it occurs at most this many times


@dataclass(frozen=True)
class Match:
    start: str  # verse_key of the first matched word
    end: str  # verse_key of the last matched word
    word: int  # 0-based word index inside the start ayah
    score: float  # 0..1 average word similarity


class QuranFinder:
    def __init__(self, ayahs: list[tuple[str, list[str]]]) -> None:
        """`ayahs`: (verse_key, normalised words) in mushaf order."""
        self._words: list[str] = []
        self._keys: list[str] = []
        self._pos: list[int] = []
        for key, words in ayahs:
            for i, w in enumerate(words):
                self._words.append(w)
                self._keys.append(key)
                self._pos.append(i)
        self._pairs: dict[tuple[str, str], list[int]] = defaultdict(list)
        self._single: dict[str, list[int]] = defaultdict(list)
        for i, w in enumerate(self._words):
            self._single[w].append(i)
            if i + 1 < len(self._words):
                self._pairs[(w, self._words[i + 1])].append(i)

    def __len__(self) -> int:
        return len(self._words)

    def _score(self, start: int, heard: list[str]) -> float:
        seg = self._words[start : start + len(heard)]
        if len(seg) < len(heard):
            return 0.0
        # Allow one dropped or extra word anywhere by also trying a shift of ±1 after each word.
        total = 0.0
        j = 0
        for h in heard:
            if j >= len(seg):
                break
            best, step = similarity(seg[j], h), 1
            if j + 1 < len(seg):
                skip = similarity(seg[j + 1], h)
                if skip > best + 0.3:  # the reciter skipped a word, or the model missed one
                    best, step = skip, 2
            total += best
            j += step
        return total / len(heard)

    def find(self, heard: list[str], *, limit: int = 3) -> list[Match]:
        heard = [h for h in heard if h]
        if len(heard) < MIN_WORDS or not self._words:
            return []
        votes: dict[int, float] = defaultdict(float)
        for i in range(len(heard) - 1):
            hits = self._pairs.get((heard[i], heard[i + 1]), [])
            for p in hits[:200]:  # very common pairs say little; cap the work
                votes[p - i] += 2.0 / math.log2(2 + len(hits))
        for i, h in enumerate(heard):
            hits = self._single.get(h, [])
            if 0 < len(hits) <= RARE:
                for p in hits:
                    votes[p - i] += 1.0 / math.log2(2 + len(hits))
        ranked = sorted(votes.items(), key=lambda kv: (-kv[1], kv[0]))[:30]
        scored: list[tuple[float, int]] = []
        for off, _ in ranked:
            off = max(0, off)
            s = self._score(off, heard)
            if s >= MIN_SCORE:
                scored.append((s, off))
        scored.sort(key=lambda t: (-t[0], t[1]))
        out: list[Match] = []
        seen: set[str] = set()
        for s, off in scored:
            key = self._keys[off]
            if key in seen:
                continue
            seen.add(key)
            last = min(off + len(heard) - 1, len(self._words) - 1)
            out.append(Match(key, self._keys[last], self._pos[off], round(s, 3)))
            if len(out) == limit:
                break
        return out
