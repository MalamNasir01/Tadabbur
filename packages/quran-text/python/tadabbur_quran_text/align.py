"""Expected-text alignment for recitation feedback (CLAUDE.md §11.1 step 4).

Needleman–Wunsch over words with integer costs, so this file and ts/align.ts give identical
results (shared vectors: test-vectors/alignment.json).

Design choices:
- A heard word that is *close* to the expected word counts as correct. We prefer missing a
  mistake over flagging a correct word, because ASR noise must never shame a correct reciter.
- Alef differences are ignored when comparing (Uthmani dagger alef vs. written alef, §DECISIONS 14).
- While recitation is in progress (`final=False`), expected words after the last thing heard are
  `pending`, not `skipped`.
"""

from dataclasses import dataclass
from typing import Literal

from .normalise import tokenise

Status = Literal["correct", "wrong", "skipped", "extra", "pending"]

MATCH = 0.6  # similarity at or above this counts as correct
GAP = 1000  # cost of a skipped or extra word
WRONG = 1000  # cost of a wrong word (cheaper than skip + extra = 2000)
NEAR = 500  # scale for near-matches: cost = round((1 - similarity) * NEAR)


@dataclass(frozen=True)
class Op:
    status: Status
    expected: int | None  # index into the expected words
    heard: int | None  # index into the heard words
    similarity: float


def _lev(a: str, b: str) -> int:
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def _sim(a: str, b: str) -> float:
    if a == b:
        return 1.0
    n = max(len(a), len(b))
    return 1.0 - _lev(a, b) / n if n else 1.0


def similarity(expected: str, heard: str) -> float:
    """0–1, ignoring alef (and the hamza seats already unified by normalise)."""
    return max(_sim(expected, heard), _sim(expected.replace("ا", ""), heard.replace("ا", "")))


def _sub_cost(s: float) -> int:
    return round((1.0 - s) * NEAR) if s >= MATCH else WRONG


def align_tokens(expected: list[str], heard: list[str], *, final: bool) -> list[Op]:
    m, n = len(expected), len(heard)
    sims = [[similarity(e, h) for h in heard] for e in expected]
    d = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(1, m + 1):
        d[i][0] = i * GAP
    for j in range(1, n + 1):
        d[0][j] = j * GAP
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            d[i][j] = min(
                d[i - 1][j - 1] + _sub_cost(sims[i - 1][j - 1]),
                d[i - 1][j] + GAP,
                d[i][j - 1] + GAP,
            )

    # Where does the recitation end in the expected text? Final: at the end. Live: wherever
    # the heard words fit best (the rest is still to come). Ties go to the LATEST end: a heard
    # word that matches a later expected word is that word (the reciter skipped), not an extra.
    end = m
    if not final:
        end = min(range(m + 1), key=lambda i: (d[i][n], -i))

    ops: list[Op] = [Op("pending", k, None, 0.0) for k in range(m - 1, end - 1, -1)]
    i, j = end, n
    while i > 0 or j > 0:
        # Tie-break order (must match TS): diagonal, then skip, then extra.
        if i > 0 and j > 0 and d[i][j] == d[i - 1][j - 1] + _sub_cost(sims[i - 1][j - 1]):
            s = sims[i - 1][j - 1]
            ops.append(Op("correct" if s >= MATCH else "wrong", i - 1, j - 1, s))
            i, j = i - 1, j - 1
        elif i > 0 and d[i][j] == d[i - 1][j] + GAP:
            ops.append(Op("skipped", i - 1, None, 0.0))
            i -= 1
        else:
            ops.append(Op("extra", None, j - 1, 0.0))
            j -= 1
    ops.reverse()
    return ops


def align(expected_text: str, heard_text: str, *, final: bool = True) -> list[Op]:
    return align_tokens(tokenise(expected_text), tokenise(heard_text), final=final)


def accuracy(ops: list[Op]) -> float:
    """Share of expected words recited correctly (pending words are not counted)."""
    counted = [o for o in ops if o.expected is not None and o.status != "pending"]
    if not counted:
        return 0.0
    c, n = sum(o.status == "correct" for o in counted), len(counted)
    return ((2000 * c + n) // (2 * n)) / 10  # integer rounding, identical to the TS version
