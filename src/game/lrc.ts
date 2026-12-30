/** At this BPM, an UltraStar beat lasts one millisecond. */
const BPM = 15000;
/** Margin over the song's typical pace, for lines sung more slowly. */
const SLOW_LINE = 1.4;

const LINE = /^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/;

/**
 * Converts LRC lyrics to UltraStar. LRC only says when each line starts, so its time is split among the words
 * by length. With no notes, everything is rap, which scores rhythm and not pitch.
 */
export function lrcToUltraStar(lrc: string): string {
  const lines = lrc.split(/\r?\n/).flatMap((line) => {
    const match = line.match(LINE);
    return match ? [{ start: Math.round((Number(match[1]) * 60 + Number(match[2])) * 1000), text: match[3].trim() }] : [];
  });
  const gapAfter = (i: number) => (lines[i + 1]?.start ?? Infinity) - lines[i].start;
  const paces = lines
    .map(({ text }, i) => gapAfter(i) / text.length)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const slowest = paces[paces.length >> 1] * SLOW_LINE;

  const phrases = lines.flatMap(({ start, text }, i) => {
    if (!text) return [];
    // An instrumental break may follow the last word: the line must not stretch to the next one
    const perLetter = Math.min(gapAfter(i), text.length * slowest) / text.length;
    const notes = [...text.matchAll(/\s*\S+/g)].map((word) => {
      const from = Math.round(start + word.index * perLetter);
      const to = Math.round(start + (word.index + word[0].length) * perLetter);
      return `R ${from} ${to - from} 0 ${word[0]}`;
    });
    return [notes.join('\n')];
  });
  return `#BPM:${BPM}\n${phrases.join('\n-\n')}\nE`;
}
