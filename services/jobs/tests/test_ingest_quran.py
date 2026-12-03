from typing import Any

from tadabbur_jobs.ingest_quran import build_fixture, clean_translation, in_scope, to_sql

ARABIC = "إِيَّاكَ نَعْبُدُ"


class FakeSource:
    def chapters(self) -> list[dict[str, Any]]:
        return [
            {
                "id": n,
                "name_arabic": "س",
                "name_simple": f"S{n}",
                "translated_name": {"name": "T"},
                "revelation_place": "makkah",
                "verses_count": 300,
                "bismillah_pre": n != 9,
            }
            for n in range(1, 115)
        ]

    def verses(self, chapter: int) -> list[dict[str, Any]]:
        n = 3 if chapter != 2 else 286
        return [
            {
                "id": chapter * 1000 + v,
                "verse_number": v,
                "verse_key": f"{chapter}:{v}",
                "text_uthmani": ARABIC,
                "text_imlaei": ARABIC,
                "juz_number": 30,
                "hizb_number": 60,
                "page_number": 600,
                "words": [
                    {"id": 1, "position": 1, "char_type_name": "word", "text_uthmani": "إِيَّاكَ"},
                    {"id": 2, "position": 2, "char_type_name": "end", "text_uthmani": "١"},
                ],
                "translations": [{"resource_id": 20, "text": "It's You<sup foot_note=1>1</sup>"}],
            }
            for v in range(1, n + 1)
        ]


def test_scope_is_the_whole_quran() -> None:
    # DECISIONS #73: all 114 surahs.
    assert in_scope(1, 7) and in_scope(2, 255) and in_scope(3, 1) and in_scope(114, 6)


def test_footnotes_removed_words_untouched() -> None:
    assert (
        clean_translation("It is You<sup foot_note=7>1</sup> we worship") == "It is You we worship"
    )


def test_fixture_keeps_text_exact_and_drops_verse_markers() -> None:
    fx = build_fixture(FakeSource())
    assert len([a for a in fx["ayahs"] if a["surah"] == 2]) == 286
    assert len({a["surah"] for a in fx["ayahs"]}) == 114
    a = fx["ayahs"][0]
    assert a["text_uthmani"] == ARABIC
    assert [w["position"] for w in a["words"]] == [1]


def test_sql_escapes_quotes() -> None:
    fx = build_fixture(FakeSource())
    sql = to_sql(fx)
    assert "It''s You" in sql and "<sup" not in sql
