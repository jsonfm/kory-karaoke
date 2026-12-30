import json
import re
import unicodedata
from bisect import bisect
from dataclasses import replace
from difflib import SequenceMatcher
from itertools import pairwise
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import numpy as np

from .chart import Pitch, Word

LINE = re.compile(r"\[(\d+):(\d+(?:\.\d+)?)\](.*)")
# Skips the symbols that stand alone, such as a note or a dash
WORD = re.compile(r"\S*\w\S*")
# Seconds that a letter takes at most, so a line does not stretch over the instrumental part after it
SLOWEST_LETTER = 0.15
# Below this, the lyrics are of another song or another version
SAME_SONG = 0.5
SAME_WORDS = 0.03
# Seconds without voice before a line
BREATH = 0.3
# Seconds that the times of Whisper may be off for the whole song
ROUGH_ERROR = 1.5


def search_lyrics(artist: str, title: str) -> list[list[Word]]:
    """The versions of the lyrics on LRCLIB."""
    query = urlencode({"artist_name": artist, "track_name": title})
    request = Request(f"https://lrclib.net/api/search?{query}", headers={"User-Agent": "ultrastar"})
    with urlopen(request, timeout=30) as response:
        return [parse_lrc(song["syncedLyrics"]) for song in json.load(response) if song["syncedLyrics"]]


def parse_lrc(lrc: str) -> list[Word]:
    """LRC only says when each line starts, so its time is split among the words by length, as in src/game/lrc.ts."""
    matches = [match for match in map(LINE.match, lrc.splitlines()) if match]
    lines = [(int(match[1]) * 60 + float(match[2]), WORD.findall(match[3])) for match in matches]
    words: list[Word] = []
    for (start, texts), following in pairwise([*lines, None]):
        letters = sum(map(len, texts))
        available = following[0] - start if following else float("inf")
        letter = min(available / letters, SLOWEST_LETTER) if letters else 0
        for i, text in enumerate(texts):
            end = start + len(text) * letter
            words.append(Word(start, end, f" {text}", ends_line=i == len(texts) - 1))
            start = end
    return words


def plain(word: Word) -> str:
    return re.sub(r"[\W_]", "", unicodedata.normalize("NFD", word.text.lower()))


def match(heard: list[Word], lyrics: list[Word]) -> SequenceMatcher:
    return SequenceMatcher(None, [plain(word) for word in heard], [plain(word) for word in lyrics], autojunk=False)


def correct(heard: list[Word], versions: list[list[Word]], pitches: list[Pitch]) -> list[Word] | None:
    """The words of the closest lyrics at the times of the audio, or None if no lyrics are close."""
    matchers = [(match(heard, lyrics), lyrics) for lyrics in versions]
    closest = max((matcher.ratio() for matcher, _ in matchers), default=0)
    if closest < SAME_SONG:
        return None
    # Many versions have the same words, and some have better times
    synced = [sync(matcher, heard, lyrics, pitches) for matcher, lyrics in matchers if matcher.ratio() > closest - SAME_WORDS]
    _, lyrics, matcher = min(synced, key=lambda version: version[0])
    return place(matcher, heard, lyrics)


def line_starts(lyrics: list[Word]) -> list[int]:
    return [i for i in range(len(lyrics)) if i == 0 or lyrics[i - 1].ends_line]


def sync(
    matcher: SequenceMatcher, heard: list[Word], lyrics: list[Word], pitches: list[Pitch]
) -> tuple[float, list[Word], SequenceMatcher]:
    """Shifts the lyrics so their lines start where the voice comes in. Also returns how far they are from it, in seconds."""
    entrances = np.array([b.start for a, b in pairwise([None, *pitches]) if a is None or b.start - a.end > BREATH])
    starts = np.array([lyrics[i].start for i in line_starts(lyrics)])
    rough = np.median([heard[a + i].start - lyrics[b + i].start for a, b, size in matcher.get_matching_blocks() for i in range(size)])

    def distance(shift: float) -> float:
        return float(np.median(np.abs(entrances[:, None] - starts - shift).min(axis=0)))

    shift = min(rough + np.arange(-ROUGH_ERROR, ROUGH_ERROR, 0.05), key=distance)
    return distance(shift), [replace(word, start=word.start + shift, end=word.end + shift) for word in lyrics], matcher


def place(matcher: SequenceMatcher, heard: list[Word], lyrics: list[Word]) -> list[Word]:
    """LRCLIB knows better when a line starts, and Whisper when each word inside it does."""
    lines = line_starts(lyrics)
    known = {i: lyrics[i].start for i in lines}
    for a, b, size in matcher.get_matching_blocks():
        for i in range(size):
            line = bisect(lines, b + i)
            line_end = lyrics[lines[line]].start if line < len(lines) else float("inf")
            if lyrics[lines[line - 1]].start < heard[a + i].start < line_end:
                known.setdefault(b + i, heard[a + i].start)
    # The rest goes between the words around it, in proportion to the times of the lyrics
    order = sorted(known)
    starts = np.interp([word.start for word in lyrics], [lyrics[i].start for i in order], [known[i] for i in order])
    return [replace(word, start=float(start), end=float(start) + word.end - word.start) for word, start in zip(lyrics, starts)]
