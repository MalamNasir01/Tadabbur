"""SQLAlchemy models mirroring `supabase/migrations` (the SQL is the source of truth, §3).

Only the columns the API reads are mapped. Never run `create_all`: migrations own the schema.
"""

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, BigInteger, Boolean, ForeignKey, Integer, SmallInteger, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Surah(Base):
    __tablename__ = "surahs"
    number: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    name_arabic: Mapped[str] = mapped_column(Text)
    name_simple: Mapped[str] = mapped_column(Text)
    name_translated: Mapped[str] = mapped_column(Text)
    revelation_place: Mapped[str] = mapped_column(Text)
    ayah_count: Mapped[int] = mapped_column(SmallInteger)
    bismillah_pre: Mapped[bool] = mapped_column(Boolean)


class Ayah(Base):
    __tablename__ = "ayahs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    surah: Mapped[int] = mapped_column(SmallInteger, ForeignKey("surahs.number"))
    ayah: Mapped[int] = mapped_column(SmallInteger)
    verse_key: Mapped[str] = mapped_column(Text)
    text_uthmani: Mapped[str] = mapped_column(Text)
    text_search: Mapped[str | None] = mapped_column(Text)
    juz: Mapped[int] = mapped_column(SmallInteger)
    page: Mapped[int | None] = mapped_column(SmallInteger)


class Word(Base):
    __tablename__ = "words"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ayah_id: Mapped[int] = mapped_column(Integer, ForeignKey("ayahs.id"))
    position: Mapped[int] = mapped_column(SmallInteger)
    text_uthmani: Mapped[str] = mapped_column(Text)
    transliteration: Mapped[str | None] = mapped_column(Text)
    translation_en: Mapped[str | None] = mapped_column(Text)
    audio_url: Mapped[str | None] = mapped_column(Text)


class Translation(Base):
    __tablename__ = "translations"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ayah_id: Mapped[int] = mapped_column(Integer, ForeignKey("ayahs.id"))
    resource_id: Mapped[int] = mapped_column(Integer)
    language: Mapped[str] = mapped_column(Text)
    text: Mapped[str] = mapped_column(Text)
    source_name: Mapped[str] = mapped_column(Text)


class Source(Base):
    __tablename__ = "sources"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    type: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text)
    attribution_text: Mapped[str] = mapped_column(Text)
    url: Mapped[str | None] = mapped_column(Text)


class Passage(Base):
    __tablename__ = "passages"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    source_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("sources.id"))
    grading: Mapped[str | None] = mapped_column(Text)
    ref: Mapped[str | None] = mapped_column(Text)


class Reflection(Base):
    __tablename__ = "reflections"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ayah_id: Mapped[int] = mapped_column(Integer, ForeignKey("ayahs.id"))
    language: Mapped[str] = mapped_column(Text)
    layer: Mapped[str] = mapped_column(Text)
    body_json: Mapped[dict[str, Any]] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(Text)
    version: Mapped[int] = mapped_column(Integer)
    is_sample: Mapped[bool] = mapped_column(Boolean)
    updated_at: Mapped[datetime]


class Citation(Base):
    __tablename__ = "citations"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    reflection_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("reflections.id"))
    passage_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("passages.id"))
    sentence_index: Mapped[int] = mapped_column(SmallInteger)
    display_ref: Mapped[str] = mapped_column(Text)


class Video(Base):
    __tablename__ = "videos"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    youtube_id: Mapped[str] = mapped_column(Text)
    title: Mapped[str] = mapped_column(Text)
    ayah_start_id: Mapped[int] = mapped_column(Integer)
    ayah_end_id: Mapped[int] = mapped_column(Integer)
    start_sec: Mapped[int] = mapped_column(Integer)
    end_sec: Mapped[int | None] = mapped_column(Integer)
    permission_status: Mapped[str] = mapped_column(Text)


class Action(Base):
    __tablename__ = "actions"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ayah_id: Mapped[int] = mapped_column(Integer)
    language: Mapped[str] = mapped_column(Text)
    text: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text)
