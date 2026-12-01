import asyncio
from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from .settings import get_settings

# asyncpg connections belong to one event loop, so keep one engine per loop. In production
# there is a single loop; tests create several.
_engines: dict[int, AsyncEngine] = {}


def engine() -> AsyncEngine:
    key = id(asyncio.get_running_loop())
    if key not in _engines:
        _engines[key] = create_async_engine(
            get_settings().database_url, pool_pre_ping=True, pool_size=5
        )
    return _engines[key]


async def session() -> AsyncIterator[AsyncSession]:
    async with async_sessionmaker(engine(), expire_on_commit=False)() as s:
        yield s
