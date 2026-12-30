import pytest

from ultrastar.chart import Pitch, Word, to_ultrastar


def notes(words: list[Word], pitches: list[Pitch]) -> list[str]:
    return to_ultrastar("Title", "Artist", "abcdefghijk", words, pitches).split("#GAP:0\n")[1].splitlines()


def test_one_note_per_word_with_its_time_and_pitch():
    assert notes([Word(1, 1.5, " Hola")], [Pitch(1, 1.5, 62)]) == [": 1000 500 2  Hola", "E"]


def test_a_note_held_across_two_words_is_split():
    words = [Word(1, 1.5, " Hola"), Word(1.5, 2, " mar")]
    assert notes(words, [Pitch(1, 2, 60)]) == [": 1000 500 0  Hola", ": 1500 500 0  mar", "E"]


def test_a_word_with_two_pitches_continues_in_a_second_note():
    assert notes([Word(1, 2, " sol")], [Pitch(1, 1.5, 60), Pitch(1.5, 2, 64)]) == [": 1000 500 0  sol", ": 1500 500 4 ~", "E"]


def test_a_word_is_held_past_its_end_but_not_after_a_silence():
    pitches = [Pitch(1, 1.6, 60), Pitch(1.7, 2.5, 62), Pitch(4, 5, 64)]
    assert notes([Word(1, 1.2, " sol")], pitches) == [": 1000 600 0  sol", ": 1700 800 2 ~", "E"]


def test_a_word_without_pitch_is_shown_but_not_scored():
    words = [Word(1, 1.5, " Hola"), Word(1.5, 2, " tú")]
    assert notes(words, [Pitch(1, 1.5, 60)]) == [": 1000 500 0  Hola", "F 1500 500 0  tú", "E"]


def test_a_word_without_pitch_ends_where_the_next_one_starts():
    words = [Word(1, 1.6, " tú"), Word(1.6, 2, " mar")]
    assert notes(words, [Pitch(1.5, 2, 60)]) == ["F 1000 500 0  tú", ": 1500 500 0  mar", "E"]


def test_a_line_that_nobody_sings_is_dropped():
    words = [Word(1, 1.5, " Hola"), Word(9, 10, " Subtítulos")]
    assert notes(words, [Pitch(1, 1.5, 60)]) == [": 1000 500 0  Hola", "E"]


def test_a_pause_or_the_end_of_a_sentence_starts_a_new_line():
    words = [Word(1, 2, " uno", ends_line=True), Word(2, 3, " dos"), Word(5, 6, " tres")]
    pitches = [Pitch(1, 2, 60), Pitch(2, 3, 62), Pitch(5, 6, 64)]
    assert notes(words, pitches).count("-") == 2


def test_a_word_moves_to_the_nearest_note_start():
    words = [Word(1, 1.4, " Hola"), Word(1.4, 2, " mar")]
    assert notes(words, [Pitch(1.1, 1.5, 60), Pitch(1.5, 2, 64)]) == [": 1100 400 0  Hola", ": 1500 500 4  mar", "E"]


def test_a_long_line_is_cut_at_its_longest_pause():
    texts = [" cuando", " la", " noche", " se", " termina", " dame", " la", " mano", " vida"]
    starts = [1, 2, 3, 4, 5, 6.5, 7.5, 8.5, 9.5]
    words = [Word(start, start + 1, text) for start, text in zip(starts, texts)]
    rows = notes(words, [Pitch(word.start, word.end, 60) for word in words])
    assert rows[rows.index("-") + 1].endswith(" dame")


def test_a_song_without_words_is_an_error():
    with pytest.raises(ValueError):
        notes([], [Pitch(1, 2, 60)])


def test_words_never_go_back_in_time():
    words = [Word(1, 1.5, " Hola"), Word(1.05, 1.1, " mi"), Word(1.6, 2, " mar")]
    rows = notes(words, [Pitch(1.15, 1.6, 60), Pitch(1.6, 2, 62)])
    starts = [int(row.split()[1]) for row in rows[:-1]]
    assert starts == sorted(starts)
