"""Supabase JWT verification (§5.1). Asymmetric keys via JWKS (Supabase's current default), with
the legacy HS256 secret as a fallback. Every non-public route depends on `current_user`."""

from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated, Any
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .db import session
from .settings import Settings, get_settings


@dataclass(frozen=True)
class User:
    id: UUID
    is_anonymous: bool
    roles: frozenset[str]


@lru_cache
def _jwks(url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(url, cache_keys=True, lifespan=3600)


def decode(token: str, s: Settings) -> dict[str, Any]:
    try:
        header = jwt.get_unverified_header(token)
        if header.get("alg") == "HS256":
            if not s.supabase_jwt_secret:
                raise HTTPException(401, "HS256 tokens are not accepted")
            key: Any = s.supabase_jwt_secret
        else:
            url = s.supabase_jwks_url or f"{s.supabase_url}/auth/v1/.well-known/jwks.json"
            key = _jwks(url).get_signing_key_from_jwt(token).key
        claims: dict[str, Any] = jwt.decode(
            token,
            key,
            algorithms=["ES256", "RS256", "HS256"],
            audience="authenticated",
            options={"require": ["exp", "sub"]},
        )
        return claims
    except HTTPException:
        raise
    except jwt.PyJWTError as e:
        raise HTTPException(401, f"invalid token: {e.__class__.__name__}") from e


async def current_user(
    request: Request,
    db: Annotated[AsyncSession, Depends(session)],
    s: Annotated[Settings, Depends(get_settings)],
) -> User:
    auth = request.headers.get("authorization", "")
    if not auth.lower().startswith("bearer "):
        raise HTTPException(401, "sign-in required")
    claims = decode(auth[7:], s)
    uid = UUID(str(claims["sub"]))
    # A valid token for a deleted account (or a reset dev database) must not work (§5.4).
    if not await db.scalar(
        text("select exists(select 1 from auth.users where id = :u)"), {"u": uid}
    ):
        raise HTTPException(401, "account no longer exists")
    roles = (
        await db.scalars(text("select role from public.user_roles where user_id = :u"), {"u": uid})
    ).all()
    return User(id=uid, is_anonymous=bool(claims.get("is_anonymous")), roles=frozenset(roles))


CurrentUser = Annotated[User, Depends(current_user)]


def require_role(*allowed: str):  # type: ignore[no-untyped-def]
    async def dep(user: CurrentUser) -> User:
        if not user.roles & set(allowed):
            raise HTTPException(403, "reviewer or editor role required")
        return user

    return dep
