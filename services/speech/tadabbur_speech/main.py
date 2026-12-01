import os

from fastapi import FastAPI, Response

from .engines import get_engine

engine = get_engine(os.environ.get("ASR_ENGINE", "mock"))
app = FastAPI(title="Tadabbur Speech", version="0.0.0")


@app.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/readyz")
async def readyz(response: Response) -> dict[str, str]:
    if not engine.is_ready():
        response.status_code = 503
        return {"status": "loading"}
    return {"status": "ready", "engine": engine.name}
