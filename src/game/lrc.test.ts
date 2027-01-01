import { expect, test } from 'vitest';
import { parseChart } from './chart';
import { lrcToUltraStar } from './lrc';

const LRC = `[ar:Nadie]
[00:10.00] uno dos
[00:11.00] tres cua
[00:12.00] cinco se
[00:13.00]
[01:00.50] fin`;

const phrases = parseChart(lrcToUltraStar(LRC)).phrases;

test('each line is a phrase that starts on time and splits its words', () => {
  expect(phrases.map(({ start }) => start)).toEqual([10000, 11000, 12000, 60500]);
  expect(phrases[0].end).toBe(11000);
  expect(phrases[0].notes.map(({ text, kind }) => [text, kind])).toEqual([['uno', 'rap'], [' dos', 'rap']]);
});

test('a line whose words come back is a chorus, and knows when they were sung before', () => {
  const lines = parseChart(lrcToUltraStar('[00:00.00] Uno, dos\n[00:02.00] tres\n[00:04.00] uno dos!\n[00:06.00] cinco')).phrases;
  expect(lines.map(({ notes }) => notes[0].kind)).toEqual(['rap', 'rap', 'chorus', 'rap']);
  expect(lines[2].echoes).toEqual([lines[0]]);
});

test('the line before a long break does not last the whole break', () => {
  const [first] = parseChart(lrcToUltraStar('[00:00.00] uno dos\n[00:01.00] uno dos\n[00:02.00] uno dos\n[00:40.00] uno dos')).phrases.slice(2);
  expect(first.end).toBeLessThan(4000);
});
