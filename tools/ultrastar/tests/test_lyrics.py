import pytest

from ultrastar.chart import Pitch, Word
from ultrastar.lyrics import correct, match, parse_lrc

LYRICS = parse_lrc("[00:10.00] Alumbra el día ♪\n[00:14.00] que nace hoy\n[00:18.00]")
# The same two lines in the audio, ten seconds later
VOICE = [Pitch(20, 23, 60), Pitch(24, 27, 62)]


def hear(first_line: str, second_line: str) -> list[Word]:
    return [
        Word(start + i, start + i + 0.5, f" {word}")
        for start, line in ((20, first_line), (24, second_line))
        for i, word in enumerate(line.split())
    ]


def test_lrc_lines_become_words_with_a_line_end():
    assert [(word.text, word.ends_line) for word in LYRICS] == [
        (" Alumbra", False), (" el", False), (" día", True), (" que", False), (" nace", False), (" hoy", True),
    ]
    assert LYRICS[0].start == 10 and LYRICS[3].start == 14


def test_a_word_heard_wrong_is_corrected_and_the_others_keep_their_time():
    words = correct(hear("alegra el dia,", "que nace hoy."), [LYRICS], VOICE)
    assert [word.text for word in words] == [word.text for word in LYRICS]
    assert [word.start for word in words] == pytest.approx([20, 21, 22, 24, 25, 26])


def test_a_word_not_heard_goes_between_its_neighbors():
    heard = [word for word in hear("alumbra el día", "que nace hoy") if word.text != " nace"]
    assert 24 < correct(heard, [LYRICS], VOICE)[4].start < 26


def test_a_repeated_chorus_does_not_hide_the_rest():
    verse, chorus, bridge = "uno dos tres", "canta canta corazón mío", "cuatro cinco seis"
    lyrics = parse_lrc(f"[00:10.00] {verse}\n[00:14.00] {chorus}\n[00:18.00] {bridge}\n[00:22.00] {chorus}")
    heard = [Word(20 + i, 20.5 + i, f" {text}") for i, text in enumerate(f"{chorus} {bridge} {chorus}".split())]
    assert len(match(heard, lyrics)) == len(heard)


def test_a_line_starts_with_the_voice_even_if_whisper_hears_it_early():
    heard = hear("alumbra el día", "que nace hoy")
    heard[3] = Word(22.8, 24.4, " que")
    assert correct(heard, [LYRICS], VOICE)[3].start == pytest.approx(24, abs=0.05)


def test_the_version_with_the_closest_words_is_used():
    other = parse_lrc("[00:10.00] alumbra el sol\n[00:14.00] que nace ya")
    assert correct(hear("alumbra el día", "que nace hoy"), [other, LYRICS], VOICE)[2].text == " día"


def test_between_equal_words_the_version_that_follows_the_voice_is_used():
    late = parse_lrc("[00:10.00] Alumbra el día\n[00:15.00] que nace hoy")
    assert correct(hear("alumbra el día", "que nace hoy"), [late, LYRICS], VOICE)[3].start == pytest.approx(24, abs=0.05)


@pytest.mark.parametrize("versions", [[], [parse_lrc("[00:01.00] otra canción distinta")]])
def test_lyrics_of_another_song_are_not_used(versions):
    assert correct(hear("alumbra el día", "que nace hoy"), versions, VOICE) is None
