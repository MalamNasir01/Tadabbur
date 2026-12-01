"""Subscriptions groundwork (M6): RevenueCat webhook → entitlements. Nothing is gated yet: which
features are paid is a product decision (OPEN_ITEMS #56). Plans: docs/pricing.md."""

import secrets
from datetime import UTC, datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .auth import CurrentUser
from .db import session
from .settings import Settings, get_settings

router = APIRouter(prefix="/v1", tags=["billing"])
DB = Annotated[AsyncSession, Depends(session)]

# RevenueCat entitlement identifiers → ours.
KNOWN = {"premium", "family", "institution", "sponsor"}
GRANTING = {
    "INITIAL_PURCHASE",
    "RENEWAL",
    "PRODUCT_CHANGE",
    "UNCANCELLATION",
    "NON_RENEWING_PURCHASE",
    "TEMPORARY_ENTITLEMENT_GRANT",
}
ENDING = {"EXPIRATION"}  # CANCELLATION keeps access until the period ends (RevenueCat semantics)
STORES = {
    "APP_STORE": "app_store",
    "MAC_APP_STORE": "app_store",
    "PLAY_STORE": "play_store",
    "STRIPE": "stripe",
    "PROMOTIONAL": "promotional",
}


class EntitlementOut(BaseModel):
    entitlement: str
    expires_at: datetime | None
    active: bool


@router.get("/me/entitlements")
async def my_entitlements(user: CurrentUser, db: DB) -> list[EntitlementOut]:
    rows = await db.execute(
        text("select entitlement, expires_at from public.entitlements where user_id = :u"),
        {"u": user.id},
    )
    now = datetime.now(UTC)
    return [
        EntitlementOut(entitlement=r[0], expires_at=r[1], active=r[1] is None or r[1] > now)
        for r in rows.all()
    ]


@router.post("/billing/revenuecat", include_in_schema=False)
async def revenuecat_webhook(
    payload: dict[str, Any],
    db: DB,
    s: Annotated[Settings, Depends(get_settings)],
    authorization: Annotated[str, Header()] = "",
) -> dict[str, str]:
    if not s.revenuecat_webhook_secret or not secrets.compare_digest(
        authorization, f"Bearer {s.revenuecat_webhook_secret}"
    ):
        raise HTTPException(401, "unauthorized")
    ev = payload.get("event") or {}
    kind, event_id = ev.get("type"), ev.get("id")
    try:
        uid = UUID(
            str(ev.get("app_user_id"))
        )  # the app configures RevenueCat with the Supabase user id
    except ValueError:
        return {"status": "ignored"}  # anonymous RevenueCat ids before login: nothing to link yet
    ents = [e for e in ev.get("entitlement_ids") or [] if e in KNOWN]
    if not ents or kind not in GRANTING | ENDING:
        return {"status": "ignored"}
    expires = ev.get("expiration_at_ms")
    exp = datetime.fromtimestamp(expires / 1000, UTC) if expires else None
    if kind in ENDING:
        exp = datetime.now(UTC)
    for e in ents:
        await db.execute(
            text("""insert into public.entitlements (user_id, entitlement, product_id, store, expires_at, last_event_id, updated_at)
                    values (:u, :e, :p, :s, :x, :id, now())
                    on conflict (user_id, entitlement) do update set product_id = excluded.product_id,
                      store = excluded.store, expires_at = excluded.expires_at,
                      last_event_id = excluded.last_event_id, updated_at = now()
                    where public.entitlements.last_event_id is distinct from excluded.last_event_id"""),
            {
                "u": uid,
                "e": e,
                "p": ev.get("product_id"),
                "s": STORES.get(str(ev.get("store"))),
                "x": exp,
                "id": event_id,
            },
        )
    await db.commit()
    return {"status": "ok"}
