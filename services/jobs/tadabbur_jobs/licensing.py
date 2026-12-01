"""Licence guard: CLAUDE.md §11.2. Book loaders refuse to run unless the source is licensed."""

from enum import StrEnum


class LicenceStatus(StrEnum):
    LICENSED = "licensed"
    PUBLIC_DOMAIN = "public_domain"
    PENDING = "pending"
    DENIED = "denied"


class LicenceError(RuntimeError):
    pass


def require_licensed(source_name: str, status: LicenceStatus | str) -> None:
    """Licensed works, or works in the public domain (e.g. classical tafsir by authors who died
    centuries ago). Anything pending or denied is refused."""
    if LicenceStatus(status) not in (LicenceStatus.LICENSED, LicenceStatus.PUBLIC_DOMAIN):
        raise LicenceError(
            f"Refusing to ingest '{source_name}': licence_status is '{status}', not licensed or public domain."
        )
