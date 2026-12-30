import { afterEach, expect, test, vi } from 'vitest';
import { lrcToUltraStar } from './game/lrc';

const { fromEntries } = Object;
const { matchAll } = String.prototype;
afterEach(() => {
  Object.assign(Object, { fromEntries });
  Object.assign(String.prototype, { matchAll });
});

test('an old TV reads lyrics and builds objects like a new browser', async () => {
  const lyrics = '[00:01.00]hola mundo\n[00:03.00]otra vez';
  const expected = lrcToUltraStar(lyrics);
  Object.assign(Object, { fromEntries: undefined });
  Object.assign(String.prototype, { matchAll: undefined });
  vi.stubGlobal('window', globalThis);
  await import('./polyfills');

  expect(lrcToUltraStar(lyrics)).toBe(expected);
  expect(Object.fromEntries(new Map([['a', 1]]))).toEqual({ a: 1 });
});
