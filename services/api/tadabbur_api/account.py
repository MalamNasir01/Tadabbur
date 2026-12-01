"""Account deletion and data export (§5.4; required by both app stores).

DELETE /v1/me removes the user's Storage files, then the Supabase Auth user. Every table that
points at a user cascades or nulls (pgTAP guard), so all rows go with it. GET /v1/me/export
returns everything we hold about the user as JSON.
"""

import json
from datetime import UTC, datetime
from typing import Annotated, Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .auth import CurrentUser
from .db import session
from .ratelimit import limiter
from .settings import Settings, get_settings

router = APIRouter(prefix="/v1/me", tags=["account"])
DB = Annotated[AsyncSession, Depends(session)]
S = Annotated[Settings, Depends(get_settings)]
PRIVATE_BUCKETS = ("notes-audio", "recordings")


async def admin_client(s: S) -> httpx.AsyncClient:  # overridden in tests
    if not s.supabase_service_role_key:
        raise HTTPException(503, "account deletion is not configured (SUPABASE_SERVICE_ROLE_KEY)")
    key = s.supabase_service_role_key
    return httpx.AsyncClient(
        base_url=s.supabase_url,
        timeout=30,
        headers={"apikey": key, "Authorization": f"Bearer {key}"},
    )


async def _delete_files(client: httpx.AsyncClient, uid: str) -> int:
    removed = 0
    for bucket in PRIVATE_BUCKETS:
        r = await client.post(
            f"/storage/v1/object/list/{bucket}", json={"prefix": uid, "limit": 1000}
        )
        if r.status_code == 404:
            continue
        r.raise_for_status()
        names = [f"{uid}/{o['name']}" for o in r.json() if o.get("name")]
        if names:
            d = await client.request(
                "DELETE", f"/storage/v1/object/{bucket}", json={"prefixes": names}
            )
            d.raise_for_status()
            removed += len(names)
    return removed


@router.delete("", status_code=204)
async def delete_me(
    user: CurrentUser, client: Annotated[httpx.AsyncClient, Depends(admin_client)]
) -> Response:
    limiter.check(f"delete:{user.id}", 5)
    async with client:
        await _delete_files(client, str(user.id))
        r = await client.delete(f"/auth/v1/admin/users/{user.id}")
        if r.status_code not in (200, 204, 404):
            raise HTTPException(
                502, "could not delete the account; nothing was kept from the request"
            )
    return Response(status_code=204)


EXPORT_QUERIES: dict[str, str] = {
    "profile": "select display_name, locale, goal, daily_minutes, reminder_time, timezone, riwayah, is_minor, kid_mode, created_at from public.profiles where id = :u",
    "bookmarks": "select a.verse_key, b.created_at from public.bookmarks b join public.ayahs a on a.id = b.ayah_id where b.user_id = :u",
    "actions": "select x.text, ua.status, ua.committed_at, ua.reminder_at from public.user_actions ua join public.actions x on x.id = ua.action_id where ua.user_id = :u",
    "check_ins": "select c.result, c.note, c.created_at from public.action_checkins c join public.user_actions ua on ua.id = c.user_action_id where ua.user_id = :u",
    "notes": "select a.verse_key, n.text, n.transcript, n.audio_path, n.created_at from public.notes n left join public.ayahs a on a.id = n.ayah_id where n.user_id = :u",
    "hifz_plans": "select sa.verse_key as ayah_start, ea.verse_key as ayah_end, p.pace_ayahs_per_day, p.status, p.created_at from public.hifz_plans p join public.ayahs sa on sa.id = p.ayah_start_id join public.ayahs ea on ea.id = p.ayah_end_id where p.user_id = :u",
    "recitation_sessions": "select sa.verse_key as ayah_start, ea.verse_key as ayah_end, r.accuracy, r.words_total, r.words_correct, r.started_at, r.ended_at from public.recitation_sessions r join public.ayahs sa on sa.id = r.ayah_start_id join public.ayahs ea on ea.id = r.ayah_end_id where r.user_id = :u",
    "recitation_mistakes": "select m.type, m.heard_text, m.expected_text, m.confidence from public.recitation_mistakes m join public.recitation_sessions r on r.id = m.session_id where r.user_id = :u",
    "review_items": "select a.verse_key, r.due_at, r.interval_days, r.repetitions, r.ease from public.review_items r join public.ayahs a on a.id = r.unit_id where r.user_id = :u",
    "consents": "select type, granted_at, revoked_at from public.consents where user_id = :u",
    "circles": "select c.name, m.role, m.joined_at from public.circle_members m join public.circles c on c.id = m.circle_id where m.user_id = :u",
    "circle_posts": "select c.name as circle, p.body, p.created_at from public.circle_posts p join public.circles c on c.id = p.circle_id where p.user_id = :u",
    "assignment_submissions": "select x.title, s.submitted_at from public.assignment_submissions s join public.assignments x on x.id = s.assignment_id where s.user_id = :u",
    "teach_logs": "select created_at from public.teach_logs where user_id = :u",
    "content_reports": "select reason, details, status, created_at from public.content_reports where user_id = :u",
}


def _jsonable(v: Any) -> Any:
    return (
        v.isoformat()
        if hasattr(v, "isoformat")
        else (float(v) if type(v).__name__ == "Decimal" else v)
    )


@router.get("/export")
async def export_me(user: CurrentUser, db: DB) -> Response:
    limiter.check(f"export:{user.id}", 10)
    data: dict[str, Any] = {"exported_at": datetime.now(UTC).isoformat(), "user_id": str(user.id)}
    for name, q in EXPORT_QUERIES.items():
        rows = (await db.execute(text(q), {"u": user.id})).mappings().all()
        data[name] = [{k: _jsonable(v) for k, v in r.items()} for r in rows]
    data["note"] = (
        "Recordings are never stored unless you opted in. Voice-note audio files stay in your private folder until you delete your account."
    )
    body = json.dumps(data, ensure_ascii=False, indent=2)
    return Response(
        body,
        media_type="application/json",
        headers={
            "Content-Disposition": 'attachment; filename="tadabbur-export.json"',
            "Cache-Control": "no-store",
        },
    )
