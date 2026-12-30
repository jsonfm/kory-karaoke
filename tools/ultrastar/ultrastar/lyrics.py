import json
import re
import unicodedata
from bisect import bisect
from dataclasses import replace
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


def match(heard: list[Word], lyrics: list[Word]) -> list[tuple[int, int]]:
    """The longest sequence of words in both. difflib is not enough: it pairs a chorus with its repetition and drops the rest."""
    a, b = [plain(word) for word in heard], [plain(word) for word in lyrics]
    longest = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in reversed(range(len(a))):
        for j in reversed(range(len(b))):
            longest[i][j] = longest[i + 1][j + 1] + 1 if a[i] == b[j] else max(longest[i + 1][j], longest[i][j + 1])
    pairs = []
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] == b[j]:
            pairs.append((i, j))
            i, j = i + 1, j + 1
        elif longest[i + 1][j] >= longest[i][j + 1]:
            i += 1
        else:
            j += 1
    return pairs


def correct(heard: list[Word], versions: list[list[Word]], pitches: list[Pitch]) -> list[Word] | None:
    """The words of the closest lyrics at the times of the audio, or None if no lyrics are close."""
    matches = [(match(heard, lyrics), lyrics) for lyrics in versions]
    matches = [(2 * len(pairs) / (len(heard) + len(lyrics)), pairs, lyrics) for pairs, lyrics in matches if pairs]
    closest = max((likeness for likeness, _, _ in matches), default=0)
    if closest < SAME_SONG:
        return None
    # Many versions have the same words, and some have better times
    synced = [(*sync(pairs, heard, lyrics, pitches), pairs) for likeness, pairs, lyrics in matches if likeness > closest - SAME_WORDS]
    _, lyrics, pairs = min(synced, key=lambda version: version[0])
    return place(pairs, heard, lyrics)


def line_starts(lyrics: list[Word]) -> list[int]:
    return [i for i in range(len(lyrics)) if i == 0 or lyrics[i - 1].ends_line]


def sync(
    pairs: list[tuple[int, int]], heard: list[Word], lyrics: list[Word], pitches: list[Pitch]
) -> tuple[float, list[Word]]:
    """Shifts the lyrics so their lines start where the voice comes in. Also returns how far they are from it, in seconds."""
    entrances = np.array([b.start for a, b in pairwise([None, *pitches]) if a is None or b.start - a.end > BREATH])
    starts = np.array([lyrics[i].start for i in line_starts(lyrics)])
    rough = np.median([heard[i].start - lyrics[j].start for i, j in pairs])

    def distance(shift: float) -> float:
        return float(np.median(np.abs(entrances[:, None] - starts - shift).min(axis=0)))

    shift = min(rough + np.arange(-ROUGH_ERROR, ROUGH_ERROR, 0.05), key=distance)
    return distance(shift), [replace(word, start=word.start + shift, end=word.end + shift) for word in lyrics]


def place(pairs: list[tuple[int, int]], heard: list[Word], lyrics: list[Word]) -> list[Word]:
    """LRCLIB knows better when a line starts, and Whisper when each word inside it does."""
    lines = line_starts(lyrics)
    known = {i: lyrics[i].start for i in lines}
    for i, j in pairs:
        line = bisect(lines, j)
        line_end = lyrics[lines[line]].start if line < len(lines) else float("inf")
        if lyrics[lines[line - 1]].start < heard[i].start < line_end:
            known.setdefault(j, heard[i].start)
    # The rest goes between the words around it, in proportion to the times of the lyrics
    order = sorted(known)
    starts = np.interp([word.start for word in lyrics], [lyrics[i].start for i in order], [known[i] for i in order])
    return [replace(word, start=float(start), end=float(start) + word.end - word.start) for word, start in zip(lyrics, starts)]
