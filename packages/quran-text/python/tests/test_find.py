from tadabbur_quran_text import QuranFinder, tokenise

# Normalised words as stored in public.words.text_normalised (mushaf order).
AYAHS = [
    ("1:1", "بسم الله الرحمن الرحيم"),
    ("1:2", "الحمد لله رب العلمين"),
    ("1:3", "الرحمن الرحيم"),
    ("1:4", "ملك يوم الدين"),
    ("1:5", "اياك نعبد واياك نستعين"),
    ("1:6", "اهدنا الصرط المستقيم"),
    ("1:7", "صرط الذين انعمت عليهم غير المغضوب عليهم ولا الضالين"),
    ("2:255", "الله لا اله الا هو الحي القيوم لا تاخذه سنه ولا نوم له ما في السموت وما في الارض"),
    ("55:13", "فباي ءالاء ربكما تكذبان"),
    ("55:14", "خلق الانسن من صلصل كالفخار"),
    ("55:15", "وخلق الجان من مارج من نار"),
    ("55:16", "فباي ءالاء ربكما تكذبان"),
    ("112:1", "قل هو الله احد"),
    ("112:2", "الله الصمد"),
    ("112:3", "لم يلد ولم يولد"),
    ("112:4", "ولم يكن له كفوا احد"),
]
FINDER = QuranFinder([(k, t.split()) for k, t in AYAHS])


def test_exact_recitation_is_found() -> None:
    [m, *_] = FINDER.find(tokenise("اياك نعبد واياك نستعين اهدنا"))
    assert (m.start, m.end, m.word) == ("1:5", "1:6", 0)
    assert m.score > 0.9


def test_recitation_from_the_middle_of_an_ayah() -> None:
    [m, *_] = FINDER.find(tokenise("الحي القيوم لا تاخذه سنه ولا نوم"))
    assert m.start == "2:255" and m.word == 5


def test_misheard_and_dropped_words_still_match() -> None:
    # "مالك" for "ملك" (a reading the model often writes), one word mis-heard, one dropped.
    heard = tokenise("مالك يوم الدين اياك نعبد نستعين")
    assert FINDER.find(heard)[0].start == "1:4"
    assert FINDER.find(tokenise("لم يلد ولم يولد ولم يكن لهو كفوا"))[0].start == "112:3"


def test_repeated_ayahs_offer_each_place() -> None:
    found = {m.start for m in FINDER.find(tokenise("فباي ءالاء ربكما تكذبان"))}
    assert {"55:13", "55:16"} <= found


def test_unrelated_speech_and_too_little_audio_find_nothing() -> None:
    assert FINDER.find(tokenise("انا ذهبت الى السوق امس مع صديقي")) == []
    assert FINDER.find(tokenise("قل هو")) == []
    assert FINDER.find([]) == []
