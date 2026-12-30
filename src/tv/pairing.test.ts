import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createPairing } from './pairing';

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  });
  vi.useFakeTimers();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const wrongFor = (pin: string) => (pin === '0000' ? '1111' : '0000');

test('remembers a phone that gave the PIN, even after a reload', async () => {
  const pairing = createPairing();
  expect(pairing.pin()).toMatch(/^\d{4}$/);
  expect(await pairing.pair('ana', wrongFor(pairing.pin()))).toBe(false);
  expect(pairing.isPaired('ana')).toBe(false);

  const right = pairing.pair('ana', pairing.pin());
  await vi.runAllTimersAsync();
  expect(await right).toBe(true);
  expect(createPairing().isPaired('ana')).toBe(true);
});

test('a wrong PIN delays the next check', async () => {
  const pairing = createPairing();
  await pairing.pair('ana', wrongFor(pairing.pin()));
  const checked = vi.fn();
  pairing.pair('ana', pairing.pin()).then(checked);
  await vi.advanceTimersByTimeAsync(900);
  expect(checked).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(200);
  expect(checked).toHaveBeenCalledWith(true);
});

test('ending the session forgets every phone', async () => {
  const pairing = createPairing();
  await pairing.pair('ana', pairing.pin());
  pairing.reset();
  expect(pairing.isPaired('ana')).toBe(false);
  expect(createPairing().isPaired('ana')).toBe(false);
});
