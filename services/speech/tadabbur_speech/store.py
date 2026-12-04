"""Session persistence. Mistakes and the summary are saved; audio never is (unless the user
opted in, which the app handles separately via Storage, M5)."""

import json
from typing import Any, Protocol
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from .session import ExpectedWord


class Store(Protocol):
    async def claim(self, session_id: UUID, jti: str) -> dict[str, Any] | None: ...
    async def expected_words(self, ayah_start_id: int, ayah_end_id: int) -> list[ExpectedWord]: ...
    async def save(self, session_id: UUID, summary: dict[str, Any], model_version: str) -> None: ...
    async def quran_words(self) -> list[tuple[str, list[str]]]: ...


class PgStore:
    def __init__(self, engine: AsyncEngine) -> None:
        self._e = engine

    async def claim(self, session_id: UUID, jti: str) -> dict[str, Any] | None:
        """Atomically mark the token used. A second use, an expired token or a wrong session fails."""
        async with self._e.begin() as c:
            row = (
                await c.execute(
                    text("""update public.recitation_sessions set token_used_at = now()
                            where id = :id and token_jti = :jti and token_used_at is null
                              and token_expires_at > now() and ended_at is null
                            returning ayah_start_id, ayah_end_id, mode, user_id"""),
                    {"id": session_id, "jti": jti},
                )
            ).first()
        return (
            None
            if row is None
            else {"ayah_start_id": row[0], "ayah_end_id": row[1], "mode": row[2], "user_id": row[3]}
        )

    async def expected_words(self, ayah_start_id: int, ayah_end_id: int) -> list[ExpectedWord]:
        async with self._e.connect() as c:
            rows = (
                await c.execute(
                    text("""select w.id, a.verse_key, w.position, w.text_uthmani, w.text_normalised
                            from public.words w join public.ayahs a on a.id = w.ayah_id
                            where a.id between :s and :e order by a.id, w.position"""),
                    {"s": ayah_start_id, "e": ayah_end_id},
                )
            ).all()
        return [ExpectedWord(i, r[1], r[2], r[0], r[3], r[4]) for i, r in enumerate(rows)]

    async def quran_words(self) -> list[tuple[str, list[str]]]:
        """Every ayah's normalised words in mushaf order, for recite-to-find (~77k words)."""
        async with self._e.connect() as c:
            rows = (
                await c.execute(
                    text("""select a.verse_key, array_agg(w.text_normalised order by w.position)
                            from public.ayahs a join public.words w on w.ayah_id = a.id
                            group by a.id, a.verse_key order by a.id""")
                )
            ).all()
        return [(str(r[0]), [str(w) for w in r[1]]) for r in rows]

    async def save(self, session_id: UUID, summary: dict[str, Any], model_version: str) -> None:
        async with self._e.begin() as c:
            await c.execute(
                text("""update public.recitation_sessions set ended_at = now(), accuracy = :acc,
                        model_version = :mv, words_total = :t, words_correct = :ok,
                        ayah_stats = cast(:stats as jsonb) where id = :id"""),
                {
                    "acc": summary["accuracy"],
                    "mv": model_version,
                    "t": summary["words_total"],
                    "ok": summary["words_correct"],
                    "stats": json.dumps(summary.get("per_ayah") or {}),
                    "id": session_id,
                },
            )
            for m in summary["mistakes"]:
                await c.execute(
                    text("""insert into public.recitation_mistakes
                              (session_id, word_id, type, heard_text, expected_text, confidence)
                            values (:s, :w, :t, :h, :e, :c)"""),
                    {
                        "s": session_id,
                        "w": m["word_id"],
                        "t": m["type"],
                        "h": m["heard"],
                        "e": m["expected"],
                        "c": m["confidence"],
                    },
                )
            # Revision queue: weak ayahs come back sooner (SM-2, migration 20261201050000).
            await c.execute(text("select public.apply_session_to_reviews(:s)"), {"s": session_id})
