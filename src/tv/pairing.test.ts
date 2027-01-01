import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createPairing } from './pairing';

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  });
  vi.stubGlobal('crypto', globalThis.crypto);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const wrongFor = (pin: string) => (pin === '000000' ? '111111' : '000000');

test('a phone with its token enters without the PIN, even after a reload', async () => {
  const pairing = createPairing();
  expect(pairing.pin()).toMatch(/^\d{6}$/);
  expect((await pairing.authorize('ana', { pin: wrongFor(pairing.pin()) })).ok).toBe(false);
  // A phone id on its own, with no token, is not let in
  expect((await pairing.authorize('ana', {})).ok).toBe(false);

  const paired = pairing.authorize('ana', { pin: pairing.pin() });
  await vi.runAllTimersAsync();
  const { ok, token } = await paired;
  expect(ok).toBe(true);
  expect(token).toMatch(/^\w{32}$/);

  // The token works without the PIN, even on a TV that reloaded
  expect((await createPairing().authorize('ana', { token })).ok).toBe(true);
  // A leaked phone id without the token still cannot stand in
  expect((await createPairing().authorize('ana', {})).ok).toBe(false);
  expect((await createPairing().authorize('ana', { token: 'x'.repeat(32) })).ok).toBe(false);
});

test('a phone that paired in another tab enters without the PIN', async () => {
  const thisTab = createPairing();
  const { token } = await createPairing().authorize('ana', { pin: thisTab.pin() });
  expect((await thisTab.authorize('ana', { token })).ok).toBe(true);
});

test('a TV with a shorter PIN from an older version gets a new one, and keeps it', () => {
  localStorage.setItem('karaoke.pin', '4821');
  const pin = createPairing().pin();
  expect(pin).toMatch(/^\d{6}$/);
  expect(createPairing().pin()).toBe(pin);
});

test('a wrong PIN delays the next check', async () => {
  const pairing = createPairing();
  await pairing.authorize('ana', { pin: wrongFor(pairing.pin()) });
  const checked = vi.fn();
  pairing.authorize('ana', { pin: pairing.pin() }).then(({ ok }) => checked(ok));
  await vi.advanceTimersByTimeAsync(900);
  expect(checked).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(200);
  expect(checked).toHaveBeenCalledWith(true);
});

test('ending the session forgets every token', async () => {
  const pairing = createPairing();
  const { token } = await pairing.authorize('ana', { pin: pairing.pin() });
  pairing.reset();
  expect((await pairing.authorize('ana', { token: token! })).ok).toBe(false);
  expect((await createPairing().authorize('ana', { token: token! })).ok).toBe(false);
});
