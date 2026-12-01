"""Quran content provider interface + mock. Real Quran Foundation adapter arrives in M1."""

from typing import Protocol

from pydantic import BaseModel


class SurahSummary(BaseModel):
    number: int
    name_simple: str
    ayah_count: int
    revelation_place: str


class QuranContentProvider(Protocol):
    async def list_surahs(self) -> list[SurahSummary]: ...


class MockQuranContent:
    """Metadata only, no Quran text. Text comes from Quran Foundation (M1), never typed by hand."""

    _SAMPLE = (
        SurahSummary(number=1, name_simple="Al-Fatihah", ayah_count=7, revelation_place="makkah"),
        SurahSummary(number=18, name_simple="Al-Kahf", ayah_count=110, revelation_place="makkah"),
        SurahSummary(number=36, name_simple="Ya-Sin", ayah_count=83, revelation_place="makkah"),
        SurahSummary(number=67, name_simple="Al-Mulk", ayah_count=30, revelation_place="makkah"),
        SurahSummary(number=112, name_simple="Al-Ikhlas", ayah_count=4, revelation_place="makkah"),
    )

    async def list_surahs(self) -> list[SurahSummary]:
        return list(self._SAMPLE)


def get_content_provider(mock_mode: bool) -> QuranContentProvider:
    if mock_mode:
        return MockQuranContent()
    raise NotImplementedError("Quran Foundation adapter is built in M1 (OPEN_ITEMS #9)")
