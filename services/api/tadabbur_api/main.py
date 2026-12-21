import hashlib
import json
import re
from datetime import date
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException, Path, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from . import account, admin, assistant, billing, circles, content, hifz, user
from .db import session
from .models import Ayah
from .schemas import AyahOut, CardOut, PackOut, SearchHit, SurahDetailOut, SurahOut
from .settings import Settings, get_settings

settings = get_settings()
settings.assert_safe()

ATTRIBUTION = "Quran data provided by Quran Foundation"
DB = Annotated[AsyncSession, Depends(session)]
Lang = Annotated[str, Query(pattern="^(en|ha|ar)$")]

app = FastAPI(title="Tadabbur API", version="0.1.0")
app.add_middleware(GZipMiddleware, minimum_size=1024)
app.include_router(admin.router)
app.include_router(user.router)
app.include_router(assistant.router)
app.include_router(hifz.router)
app.include_router(circles.router)
app.include_router(account.router)
app.include_router(billing.router)
if settings.app_env == "local":
    # Expo web preview and dev tools on this machine only.
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=r"http://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?",
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["*"],
        expose_headers=["ETag"],
    )
elif settings.cors_origins:
    # Deployed: only the review web app's own address(es), never "*".
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["ETag"],
    )


def cached(request: Request, body: Any, max_age: int = 3600) -> Response:
    """Public, cacheable JSON with a strong ETag; answers 304 when the client already has it."""
    if isinstance(body, BaseModel):
        payload: Any = body.model_dump(mode="json")
    elif isinstance(body, list):
        payload = [b.model_dump(mode="json") if isinstance(b, BaseModel) else b for b in body]
    else:
        payload = body
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
    etag = '"' + hashlib.sha256(raw).hexdigest()[:32] + '"'
    headers = {"ETag": etag, "Cache-Control": f"public, max-age={max_age}"}
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers=headers)
    return Response(raw, media_type="application/json", headers=headers)


@app.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/v1/meta")
async def meta(s: Annotated[Settings, Depends(get_settings)]) -> dict[str, object]:
    return {
        "mock_mode": s.mock_mode,
        "sample_label": "SAMPLE — NOT SCHOLAR-REVIEWED" if s.mock_mode else None,
        "attribution": ATTRIBUTION,
    }


@app.get("/v1/surahs", response_model=list[SurahOut])
async def list_surahs(request: Request, db: DB) -> Response:
    return cached(request, await content.list_surahs(db))


@app.get("/v1/surahs/{number}", response_model=SurahDetailOut)
async def get_surah(
    request: Request, db: DB, number: int, translations: Annotated[str, Query()] = "en"
) -> Response:
    s = await content.get_surah(db, number)
    if s is None:
        raise HTTPException(404, "surah not found")
    ayahs = await content.ayahs_where(db, Ayah.surah == number, languages=_langs(translations))
    return cached(request, SurahDetailOut(**s.model_dump(), ayahs=ayahs))


@app.get("/v1/pages/{page}", response_model=list[AyahOut])
async def get_page(
    request: Request,
    db: DB,
    page: Annotated[int, Path(ge=1, le=604)],
    translations: Annotated[str, Query()] = "",
) -> Response:
    """Ayahs (with words) whose words appear on this mushaf page: those that start on it, plus
    the one before, which may run onto it. The app places the words with its line layout."""
    langs = _langs(translations) if translations else []
    first = await db.scalar(select(func.min(Ayah.id)).where(Ayah.page == page))
    if first is None:
        raise HTTPException(404, "page not available")
    last = await db.scalar(select(func.max(Ayah.id)).where(Ayah.page == page))
    found = await content.ayahs_where(
        db, Ayah.id.between(first - 1, last), languages=langs, words=True
    )
    return cached(request, found)


_VERSE_KEY = re.compile(r"^\d{1,3}:\d{1,3}$")


@app.get("/v1/ayahs/{verse_key}", response_model=AyahOut)
async def get_ayah(
    request: Request,
    db: DB,
    verse_key: str,
    translations: Annotated[str, Query()] = "en",
    words: bool = False,
) -> Response:
    _check_key(verse_key)
    found = await content.ayahs_where(
        db, Ayah.verse_key == verse_key, languages=_langs(translations), words=words
    )
    if not found:
        raise HTTPException(404, "ayah not available")
    return cached(request, found[0])


@app.get("/v1/ayahs/{verse_key}/card", response_model=CardOut)
async def get_card(request: Request, db: DB, verse_key: str, lang: Lang = "en") -> Response:
    _check_key(verse_key)
    card = await content.get_card(db, verse_key, lang)
    if card is None:
        raise HTTPException(404, "no published card for this ayah yet")
    return cached(request, card, max_age=600)


@app.get("/v1/daily-ayah", response_model=AyahOut)
async def daily_ayah(request: Request, db: DB, lang: Lang = "en") -> Response:
    key = await content.daily_ayah_key(db, lang, date.today())
    if key is None:
        raise HTTPException(404, "no content loaded (run `pnpm seed:fetch`)")
    found = await content.ayahs_where(db, Ayah.verse_key == key, languages=_langs(lang))
    return cached(request, found[0], max_age=900)


@app.get("/v1/search", response_model=list[SearchHit])
async def search(
    request: Request,
    db: DB,
    q: Annotated[str, Query(min_length=2, max_length=100)],
    translations: Annotated[str, Query()] = "en",
) -> Response:
    return cached(request, await content.search(db, q, _langs(translations)), max_age=300)


_PACK = re.compile(r"^(surah|juz)-(\d{1,3})$")


@app.get("/v1/packs/{pack_id}", response_model=PackOut)
async def get_pack(request: Request, db: DB, pack_id: str, lang: Lang = "en") -> Response:
    """Offline pack: text, EN+HA translations, words and published cards (§12.6). Gzipped."""
    m = _PACK.match(pack_id)
    if not m:
        raise HTTPException(400, "pack_id must look like surah-18 or juz-30")
    kind, n = m.group(1), int(m.group(2))
    cond = Ayah.surah == n if kind == "surah" else Ayah.juz == n
    ayahs = await content.ayahs_where(db, cond, languages=["en", "ha"], words=True)
    if not ayahs:
        raise HTTPException(404, "pack not available")
    surah_numbers = sorted({a.surah for a in ayahs})
    surahs = [s for s in await content.list_surahs(db) if s.number in surah_numbers]
    rows = (await db.scalars(select(Ayah).where(cond))).all()
    cards = list((await content.cards_for(db, list(rows), lang)).values())
    body = {
        "pack_id": pack_id,
        "attribution": ATTRIBUTION,
        "surahs": [s.model_dump(mode="json") for s in surahs],
        "ayahs": [a.model_dump(mode="json") for a in ayahs],
        "cards": [c.model_dump(mode="json") for c in cards],
    }
    version = hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()[:16]
    return cached(request, {"version": version, **body}, max_age=86400)


def _langs(raw: str) -> list[str]:
    langs = [x for x in raw.split(",") if x in ("en", "ha", "ar")]
    return langs or ["en"]


def _check_key(verse_key: str) -> None:
    if not _VERSE_KEY.match(verse_key):
        raise HTTPException(400, "verse_key must look like 2:255")
