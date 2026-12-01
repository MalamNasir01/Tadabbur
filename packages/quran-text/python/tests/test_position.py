from tadabbur_quran_text import NGramIndex, locate_start, tokenise

FATIHA_2_4 = tokenise("ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ مَـٰلِكِ يَوْمِ ٱلدِّينِ")


def test_starting_mid_range_is_found() -> None:
    heard = tokenise("الرحمن الرحيم مالك")
    assert locate_start(FATIHA_2_4, heard) == 4


def test_unclear_start_defaults_to_beginning() -> None:
    assert locate_start(FATIHA_2_4, tokenise("قل هو")) == 0
    assert locate_start(FATIHA_2_4, []) == 0


def test_index_finds_the_ayah_being_recited() -> None:
    idx = NGramIndex()
    idx.add("1:2", tokenise("ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ"))
    idx.add("1:3", tokenise("ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ"))
    idx.add("112:1", tokenise("قُلْ هُوَ ٱللَّهُ أَحَدٌ"))
    hits = idx.lookup(tokenise("قل هو الله احد"))
    assert hits[0].verse_key == "112:1" and hits[0].position == 0
    assert idx.lookup(tokenise("الرحمن الرحيم"))[0].verse_key == "1:3"


def test_vowel_marks_compare_without_spelling_noise() -> None:
    from tadabbur_quran_text import same_vowels

    assert same_vowels("ٱلْعَـٰلَمِينَ", "الْعَالَمِينَ")  # Uthmani vs modern spelling: same vowels
    assert not same_vowels("نَعْبُدُ", "نَعْبِدُ")  # damma vs kasra: a real tashkeel mistake
    assert same_vowels("نَعْبُدُ", "نعبد")  # no marks heard: never flagged
