import { expect, test } from 'vitest';
import { t } from '../shared/language';
import { parseChart } from './chart';

const SONG = `#TITLE:Prueba
#ARTIST:Nadie
#BPM:150,0
#GAP:1000
#VIDEO:v=abcdefghijk,co=x.jpg
: 0 4 0 La
* 4 4 2  luz~
- 10
F 12 2 5 eh
R 14 2 5  oh
E
`;

test('converts beats to milliseconds and splits phrases', () => {
  const chart = parseChart(SONG);
  expect(chart.video).toBe('abcdefghijk');
  expect(chart.phrases).toHaveLength(2);
  expect(chart.phrases[0]).toMatchObject({ start: 1000, end: 1800 });
  expect(chart.phrases[0].notes[1]).toMatchObject({ start: 1400, end: 1800, pitch: 2, kind: 'golden', text: ' luz' });
  expect(chart.phrases[1].notes.map((note) => note.kind)).toEqual(['freestyle', 'rap']);
});

test('uses only the first voice of a duet', () => {
  const chart = parseChart('#BPM:100\nP1\n: 0 4 0 uno\nP2\n: 0 4 7 dos\nE');
  expect(chart.phrases[0].notes.map((note) => note.text)).toEqual(['uno']);
});

test('rejects a file without notes or BPM', () => {
  expect(() => parseChart('hola')).toThrow(t().imports.noNotes);
  expect(() => parseChart(': 0 4 0 La')).toThrow(t().imports.noNotes);
});

test('reads the video from VIDEOURL, as UltraSinger writes it', () => {
  const chart = parseChart('#VIDEO:Nadie - Prueba.mp4\n#VIDEOURL:https://www.youtube.com/watch?v=abcdefghijk\n#BPM:300\n: 0 4 0 La \nE');
  expect(chart.video).toBe('abcdefghijk');
});
