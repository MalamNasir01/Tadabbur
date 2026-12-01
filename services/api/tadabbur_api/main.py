from typing import Annotated

from fastapi import Depends, FastAPI, Response

from .content import QuranContentProvider, SurahSummary, get_content_provider
from .settings import Settings, get_settings

settings = get_settings()
settings.assert_safe()

app = FastAPI(title="Tadabbur API", version="0.0.0")


def content(s: Annotated[Settings, Depends(get_settings)]) -> QuranContentProvider:
    return get_content_provider(s.mock_mode)


@app.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/v1/meta")
async def meta(s: Annotated[Settings, Depends(get_settings)]) -> dict[str, object]:
    return {
        "mock_mode": s.mock_mode,
        "sample_label": "SAMPLE — NOT SCHOLAR-REVIEWED" if s.mock_mode else None,
        "attribution": "Quran data provided by Quran Foundation",
    }


@app.get("/v1/surahs")
async def list_surahs(
    response: Response, provider: Annotated[QuranContentProvider, Depends(content)]
) -> list[SurahSummary]:
    response.headers["Cache-Control"] = "public, max-age=3600"
    return await provider.list_surahs()
