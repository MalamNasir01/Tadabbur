import pytest
from tadabbur_jobs.licensing import LicenceError, require_licensed


@pytest.mark.parametrize(
    "status", ["pending", "denied"]
)  # public_domain is allowed (DECISIONS #53)
def test_book_ingestion_refuses_unlicensed(status: str) -> None:
    with pytest.raises(LicenceError):
        require_licensed("Asbab al-Nuzul (al-Wahidi)", status)


def test_book_ingestion_allows_licensed() -> None:
    require_licensed("Asbab al-Nuzul (al-Wahidi)", "licensed")
