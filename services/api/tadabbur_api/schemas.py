"""Response models. These become the OpenAPI spec and the app's TypeScript types."""

from typing import Literal

from pydantic import BaseModel

NO_OCCASION = "No specific occasion of revelation is reported for this ayah."


class SurahOut(BaseModel):
    number: int
    name_arabic: str
    name_simple: str
    name_translated: str
    revelation_place: str
    ayah_count: int
    bismillah_pre: bool
    available_ayahs: int  # how many ayahs are in the launch scope / downloaded


class TranslationOut(BaseModel):
    language: str
    resource_id: int
    source_name: str
    text: str


class WordOut(BaseModel):
    position: int
    text_uthmani: str
    transliteration: str | None
    translation_en: str | None
    audio_url: str | None


class AyahOut(BaseModel):
    verse_key: str
    surah: int
    ayah: int
    text_uthmani: str
    juz: int
    page: int | None
    translations: list[TranslationOut]
    words: list[WordOut] | None = None
    has_card: bool = False


class SurahDetailOut(SurahOut):
    ayahs: list[AyahOut]


class CitationOut(BaseModel):
    display_ref: str
    source_name: str
    attribution: str
    grading: Literal["sahih", "hasan", "daif", "disputed", "unknown"] | None


class SentenceOut(BaseModel):
    text: str
    citations: list[CitationOut]


class LayerOut(BaseModel):
    id: int | None = None  # reflection id, for "Report an issue"
    sentences: list[SentenceOut]


class ContextLayerOut(LayerOut):
    period: str | None = None
    place: str | None = None
    occasion: str | None = None
    occasion_grading: str | None = None
    no_occasion_message: str | None = None


class ActionOut(BaseModel):
    id: int
    text: str


class VideoOut(BaseModel):
    youtube_id: str
    title: str
    start_sec: int
    end_sec: int | None


class CardOut(BaseModel):
    verse_key: str
    language: str
    is_sample: bool
    meaning: LayerOut | None
    context: ContextLayerOut | None
    lessons: LayerOut | None
    action: LayerOut | None
    teach: LayerOut | None
    commit_action: ActionOut | None
    videos: list[VideoOut]


class SearchHit(BaseModel):
    verse_key: str
    text_uthmani: str
    snippet: str
    match: Literal["arabic", "translation"]


class PackOut(BaseModel):
    pack_id: str
    version: str
    attribution: str
    surahs: list[SurahOut]
    ayahs: list[AyahOut]
    cards: list[CardOut]
