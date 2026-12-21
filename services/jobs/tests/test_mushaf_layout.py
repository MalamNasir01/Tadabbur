from tadabbur_jobs.mushaf_layout import build_page


def v(key: str, words: list[tuple[int, int, str]], page: int = 3) -> dict:  # type: ignore[type-arg]
    return {"k": key, "juz": 1, "hizb": 1, "w": [[p, ln, page, t] for p, ln, t in words]}


def test_words_group_into_lines_with_the_ayah_number_marked() -> None:
    page = build_page(
        3,
        [
            v("2:6", [(1, 1, "word"), (2, 1, "word"), (3, 2, "word"), (4, 2, "end")]),
            v("2:7", [(1, 2, "word")] + [(2, ln, "word") for ln in range(3, 16)]),
        ],
        "2:8",
    )
    assert page["l"][0] == [[2, 6, 1, 2, 0]]
    assert page["l"][1] == [[2, 6, 3, 3, 1], [2, 7, 1, 1, 0]]
    assert len(page["l"]) == 15


def test_two_empty_lines_before_ayah_one_are_header_and_bismillah() -> None:
    lines = [(1, ln, "word") for ln in range(3, 16)]
    page = build_page(3, [v("3:1", lines)], None)
    assert page["l"][:2] == ["H3", "B"]


def test_one_empty_line_at_the_bottom_is_the_next_surahs_header() -> None:
    page = build_page(3, [v("2:286", [(1, ln, "word") for ln in range(1, 15)])], "3:1")
    assert page["l"][-1] == "H3" and len(page["l"]) == 15


def test_one_empty_line_at_the_top_is_the_bismillah_except_at_tawbah() -> None:
    body = [(1, ln, "word") for ln in range(2, 16)]
    assert build_page(3, [v("3:1", body)], None)["l"][0] == "B"
    assert build_page(3, [v("9:1", body)], None)["l"][0] == "H9"
