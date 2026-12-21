from tadabbur_jobs.ingest_ihya import (
    MAX_CHARS,
    Piece,
    clean,
    en_link,
    link,
    pieces_of,
    quotations,
)
from tadabbur_quran_text import QuranFinder, tokenise

# A tiny "Quran" for the matcher: 112 (al-Ikhlas) and 103 (al-'Asr), normalised.
AYAHS = [
    ("112:1", "قل هو الله أحد"),
    ("112:2", "الله الصمد"),
    ("112:3", "لم يلد ولم يولد"),
    ("112:4", "ولم يكن له كفوا أحد"),
    ("103:1", "والعصر"),
    ("103:2", "إن الإنسان لفي خسر"),
    ("103:3", "إلا الذين آمنوا وعملوا الصالحات وتواصوا بالحق وتواصوا بالصبر"),
]
FINDER = QuranFinder([(k, tokenise(t)) for k, t in AYAHS])


def piece(t: str) -> Piece:
    return Piece("كتاب", "باب", "", t, 1, 1)


def test_wiki_markup_is_removed_and_headings_become_sections() -> None:
    wt = """{{ترويسة|عنوان=[[إحياء علوم الدين]]|باب={{x|y}}}}
===فضيلة العلم===
قال تعالى "[[قل هو الله أحد]]" وهذا كلام '''مهم''' جدا عن العلم.<ref>حاشية</ref>
[[تصنيف:كتب]]"""
    out = clean(wt)
    assert out == [("فضيلة العلم", 'قال تعالى "قل هو الله أحد" وهذا كلام مهم جدا عن العلم.')]


def test_pages_split_into_pieces_no_longer_than_the_limit() -> None:
    para = " ".join(f"هذه جملة رقم {i} في الكتاب." for i in range(400))
    page = {
        "title": "إحياء علوم الدين/كتاب العلم/الباب الأول",
        "pageid": 7,
        "revid": 9,
        "wikitext": f"==قسم==\n{para}",
    }
    ps = pieces_of(page)
    assert len(ps) > 1 and all(len(p.text) <= MAX_CHARS for p in ps)
    assert ps[0].book == "كتاب العلم" and ps[0].chapter == "الباب الأول"
    assert ps[0].ref == "Ihya' 'Ulum al-Din, كتاب العلم › الباب الأول › قسم"


def test_a_cued_quotation_links_to_its_ayah() -> None:
    p = piece('وقال الله تعالى "لم يلد ولم يولد ولم يكن له كفوا أحد" فدل على التنزيه.')
    link(p, FINDER)
    assert [x[0] for x in p.links] == ["112:3"]


def test_joined_quotations_link_to_each_ayah() -> None:
    p = piece('قال تعالى "والعصر - إن الإنسان لفي خسر - إلا الذين آمنوا وعملوا الصالحات" وفيه.')
    link(p, FINDER)
    assert {x[0] for x in p.links} >= {"103:2", "103:3"}


def test_a_hadith_quotation_is_not_mistaken_for_an_ayah() -> None:
    p = piece('قال صلى الله عليه وسلم "إنما الأعمال بالنيات وإنما لكل امرئ ما نوى" وهذا أصل.')
    link(p, FINDER)
    assert p.links == []


def test_a_short_uncued_quotation_is_not_linked() -> None:
    # Three Quran words with no "Allah said" cue could be anyone's words: too weak to link.
    p = piece('وكان يقول "قل هو الله" كثيرا.')
    assert quotations(p.text)[0][1] is False
    link(p, FINDER)
    assert p.links == []


TR = {
    "3:17": "Who are the patient, the true, the obedient, those who spend and seek forgiveness.",
    "3:18": "Allah witnesses that there is no deity except Him, and so do the angels and those "
    "of knowledge, maintaining it in justice.",
    "3:19": "Indeed, the religion in the sight of Allah is Islam.",
    "3:20": "So if they argue with you, say I have submitted myself to Allah.",
}


def test_english_reference_is_kept_when_the_words_agree() -> None:
    p = piece(
        "God says: God, angels and those learned men who stand on justice bear testimony "
        "that there is no deity but He - 3: 18. Now look how God began."
    )
    en_link(p, TR, {3: 200})
    assert [x[0] for x in p.links] == ["3:18"]


def test_english_reference_off_by_one_is_corrected() -> None:
    p = piece(
        "God says: God, angels and those learned men who stand on justice bear testimony "
        "that there is no deity but He - 3: 19."
    )
    en_link(p, TR, {3: 200})
    assert [x[0] for x in p.links] == ["3:18"]


def test_english_reference_that_does_not_match_is_dropped() -> None:
    p = piece("God says: Eat and drink and be merry on the day of the feast - 3: 18.")
    en_link(p, TR, {3: 200})
    assert p.links == []


def test_misprinted_number_is_recovered_only_when_the_surah_has_a_clear_match() -> None:
    # The book prints e.g. "2: 297" (al-Baqarah has 286 ayahs): the right surah, a wrong number.
    p = piece("God says: there is no deity but He and the angels bear witness - 3: 99.")
    en_link(p, TR, {3: 200})
    assert [x[0] for x in p.links] == ["3:18"]
    q = piece("God says: eat and drink and be merry on the feast day - 3: 99.")
    en_link(q, TR, {3: 200})
    assert q.links == []
    r = piece("God says: there is no deity but He and the angels bear witness - 115: 1.")
    en_link(r, TR, {3: 200})
    assert r.links == []  # no such surah
