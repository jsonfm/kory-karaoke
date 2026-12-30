from dataclasses import dataclass, replace
from itertools import pairwise

# At this BPM an UltraStar beat lasts one millisecond, as in src/game/lrc.ts
BPM = 15000
MIDDLE_C = 60
# Seconds. A shorter note is a slide between two others
SHORTEST_NOTE = 0.08
# A longer silence ends the word, even if there is more voice before the next one
LONGEST_BREAK = 0.25
WHISPER_ERROR = 0.2
NEW_LINE_PAUSE = 0.8
# Letters
LONGEST_LINE = 40


@dataclass(frozen=True)
class Word:
    start: float
    end: float
    # As Whisper gives it, with the space before the word
    text: str
    ends_line: bool = False


@dataclass(frozen=True)
class Pitch:
    start: float
    end: float
    midi: int


def align(words: list[Word], pitches: list[Pitch]) -> list[Word]:
    """Moves each word to the nearest note start: Whisper knows the words well, but their times only roughly."""
    aligned: list[Word] = []
    for word in words:
        start = min((pitch.start for pitch in pitches), key=lambda start: abs(start - word.start))
        taken = aligned and start <= aligned[-1].start
        if abs(start - word.start) <= WHISPER_ERROR and start < word.end and not taken:
            word = replace(word, start=start)
        if aligned:
            start = max(word.start, aligned[-1].start)
            word = replace(word, start=start, end=max(word.end, start))
            aligned[-1] = replace(aligned[-1], end=min(aligned[-1].end, start))
        aligned.append(word)
    return aligned


def split_lines(words: list[Word]) -> list[list[Word]]:
    lines: list[list[Word]] = [[]]
    for word, following in pairwise([*words, None]):
        lines[-1].append(word)
        if following and (word.ends_line or following.start - word.end > NEW_LINE_PAUSE):
            lines.append([])
    return [part for line in lines for part in split_long(line)]


def split_long(line: list[Word]) -> list[list[Word]]:
    """Cuts at the longest pause, or near the middle if there is none, and leaves no word alone."""
    cuts = range(2, len(line) - 1)
    if not cuts or sum(len(word.text) for word in line) <= LONGEST_LINE:
        return [line]
    cut = max(cuts, key=lambda i: (round(line[i].start - line[i - 1].end, 1), -abs(i - len(line) / 2)))
    return [*split_long(line[:cut]), *split_long(line[cut:])]


def sung(word: Word, until: float, pitches: list[Pitch]) -> list[Pitch]:
    """The notes of a word. It may hold them past the end that Whisper gives, up to the next word."""
    notes: list[Pitch] = []
    end = word.end
    for pitch in pitches:
        start, stop = max(pitch.start, word.start), min(pitch.end, until)
        if stop - start < SHORTEST_NOTE:
            continue
        if start > end + LONGEST_BREAK:
            break
        end = max(end, stop)
        if notes and notes[-1].midi == pitch.midi and start - notes[-1].end < SHORTEST_NOTE:
            notes[-1] = Pitch(notes[-1].start, stop, pitch.midi)
        else:
            notes.append(Pitch(start, stop, pitch.midi))
    return notes


def to_ultrastar(title: str, artist: str, video: str, words: list[Word], pitches: list[Pitch]) -> str:
    words = align(words, pitches)
    notes = {
        word: sung(word, following.start if following else float("inf"), pitches)
        for word, following in pairwise([*words, None])
    }
    lines = [
        "\n".join(row for word in line for row in rows(word, notes[word]))
        for line in split_lines(words)
        # Whisper makes up text during instrumental parts, where nobody sings
        if any(notes[word] for word in line)
    ]
    if not lines:
        raise ValueError("no se encontró ninguna voz")
    header = f"#TITLE:{title}\n#ARTIST:{artist}\n#VIDEOURL:https://youtu.be/{video}\n#BPM:{BPM}\n#GAP:0\n"
    return header + "\n-\n".join(lines) + "\nE\n"


def rows(word: Word, notes: list[Pitch]) -> list[str]:
    if not notes:
        # Freestyle: shows the word without scoring it
        return [row("F", word.start, word.end, MIDDLE_C, word.text)]
    return [row(":", note.start, note.end, note.midi, "~" if i else word.text) for i, note in enumerate(notes)]


def row(kind: str, start: float, end: float, midi: int, text: str) -> str:
    from_ms, to_ms = round(start * 1000), round(end * 1000)
    return f"{kind} {from_ms} {to_ms - from_ms} {midi - MIDDLE_C} {text}"
