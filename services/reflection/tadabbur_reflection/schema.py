"""The strict JSON shape the LLM must return (§11.2), and how it maps to card sentences."""

from typing import Literal

from pydantic import BaseModel, Field

Grading = Literal["sahih", "hasan", "daif", "disputed", "unknown"]


class DraftContext(BaseModel):
    period: str | None = None
    place: str | None = None
    occasion: str | None = None
    occasion_grading: Grading | None = None
    scene: str | None = None


class CitationRef(BaseModel):
    sentence_id: str
    passage_ids: list[int]


class Draft(BaseModel):
    meaning_summary: str = Field(min_length=1)
    context: DraftContext
    lessons: list[str] = Field(min_length=2, max_length=4)
    action: str = Field(min_length=1)
    teach_child: str = Field(min_length=1)
    citations: list[CitationRef]

    def units(self) -> list[tuple[str, str]]:
        """Every visible sentence with its ID, in card order."""
        out = [("meaning_summary", self.meaning_summary)]
        if self.context.scene:
            out.append(("context.scene", self.context.scene))
        if self.context.occasion:
            out.append(("context.occasion", self.context.occasion))
        out += [(f"lessons.{i}", t) for i, t in enumerate(self.lessons)]
        out += [("action", self.action), ("teach_child", self.teach_child)]
        return out

    def cited(self, sentence_id: str) -> list[int]:
        return [p for c in self.citations if c.sentence_id == sentence_id for p in c.passage_ids]


class Passage(BaseModel):
    id: int
    source_type: str
    source_name: str
    text: str
    grading: Grading | None = None
    ref: str | None = None
    verse_key: str | None = None  # whole-Quran questions: the ayah this passage explains
    translation: str | None = None  # …and its published English translation, for the model

    @property
    def is_sample(self) -> bool:
        return self.source_name.startswith("SAMPLE")
