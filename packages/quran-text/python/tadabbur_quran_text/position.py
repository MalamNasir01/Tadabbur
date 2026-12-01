"""Find where a reciter is (CLAUDE.md §11.1 step 5).

- `locate_start`: inside a chosen range, where did the reciter begin? Uses the first few heard
  words, so starting mid-range doesn't mark everything before as skipped.
- `NGramIndex`: word-trigram index over many ayahs (the launch scope), to find which ayah is being
  recited when the user hasn't chosen one (voice search, auto-follow).
"""

from collections import defaultdict
from dataclasses import dataclass

from .align import MATCH, similarity

WINDOW = 3


def locate_start(expected: list[str], heard: list[str], *, window: int = WINDOW) -> int:
    """Index in `expected` where the first heard words fit best (0 if unclear)."""
    probe = heard[:window]
    if not probe or not expected:
        return 0
    best, best_score = 0, 0.0
    for start in range(len(expected)):
        seg = expected[start : start + len(probe)]
        score = sum(similarity(e, h) for e, h in zip(seg, probe, strict=False)) / len(probe)
        if score > best_score + 1e-9:
            best, best_score = start, score
    # Only move the start when the match is convincing; otherwise assume the beginning.
    return best if best_score >= MATCH + 0.15 else 0


@dataclass(frozen=True)
class Hit:
    verse_key: str
    position: int  # 0-based word index within the ayah
    score: int  # number of matching trigrams


class NGramIndex:
    def __init__(self) -> None:
        self._grams: dict[tuple[str, ...], list[tuple[str, int]]] = defaultdict(list)

    def add(self, verse_key: str, words: list[str]) -> None:
        for i in range(max(0, len(words) - WINDOW + 1)):
            self._grams[tuple(words[i : i + WINDOW])].append((verse_key, i))
        if 0 < len(words) < WINDOW:  # very short ayahs (e.g. 112:1 has 4 words; 55:13…)
            self._grams[tuple(words)].append((verse_key, 0))

    def lookup(self, heard: list[str], *, limit: int = 5) -> list[Hit]:
        votes: dict[tuple[str, int], int] = defaultdict(int)
        for i in range(max(1, len(heard) - WINDOW + 1)):
            for key, pos in self._grams.get(tuple(heard[i : i + WINDOW]), []):
                votes[(key, pos - i)] += 1
        ranked = sorted(votes.items(), key=lambda kv: (-kv[1], kv[0][0], kv[0][1]))
        return [Hit(k, max(0, p), s) for (k, p), s in ranked[:limit]]
