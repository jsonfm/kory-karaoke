import { createSignal } from 'solid-js';
import { makeToken, storedPin } from '../shared/ids';
import { STORAGE_KEYS } from '../shared/storageKeys';

const WRONG_PIN_MS = 1000;

const readPin = () => storedPin(STORAGE_KEYS.pin);

/** Tokens by phone id. An older version saved an array of ids: those phones enter the PIN once more. */
function readTokens(): Record<string, string> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.pairedPhones) ?? '{}');
    return saved && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

export type Auth = { ok: boolean; token?: string };

/** Which phones may enter. A phone gives the PIN once; the TV answers with a token it must show from then on. */
export function createPairing() {
  const [pin, setPin] = createSignal(readPin());
  let tokens = readTokens();
  let lastCheck: Promise<unknown> = Promise.resolve();

  return {
    pin,
    /**
     * A phone with the right token is let in without the PIN. A phone with the PIN gets a fresh token to keep.
     * Checks one PIN at a time, and waits after a wrong one: a PIN this short could be guessed by trying them all.
     */
    authorize(phoneId: string, credentials: { pin?: string; token?: string }): Promise<Auth> {
      if (credentials.token && tokens[phoneId] === credentials.token) return Promise.resolve({ ok: true });
      if (credentials.pin === undefined) return Promise.resolve({ ok: false });
      const attempt = credentials.pin;
      const check = lastCheck.then((): Auth => {
        if (attempt !== pin()) return { ok: false };
        const token = makeToken();
        tokens[phoneId] = token;
        localStorage.setItem(STORAGE_KEYS.pairedPhones, JSON.stringify(tokens));
        return { ok: true, token };
      });
      lastCheck = check.then(({ ok }) => ok || new Promise((resolve) => setTimeout(resolve, WRONG_PIN_MS)));
      return check;
    },
    reset() {
      tokens = {};
      localStorage.removeItem(STORAGE_KEYS.pairedPhones);
      localStorage.removeItem(STORAGE_KEYS.pin);
      setPin(readPin());
    },
  };
}
export type Pairing = ReturnType<typeof createPairing>;
