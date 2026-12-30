import { createSignal } from 'solid-js';
import { storedPin } from '../shared/ids';
import { STORAGE_KEYS } from '../shared/storageKeys';

const WRONG_PIN_MS = 1000;

const readPin = () => storedPin(STORAGE_KEYS.pin);

/** Which phones may enter. A phone gives the PIN once, and the TV remembers it until the session ends. */
export function createPairing() {
  const [pin, setPin] = createSignal(readPin());
  let paired = new Set<string>(JSON.parse(localStorage.getItem(STORAGE_KEYS.pairedPhones) ?? '[]'));
  let lastCheck: Promise<unknown> = Promise.resolve();

  return {
    pin,
    isPaired: (phoneId: string) => paired.has(phoneId),
    /** Checks one PIN at a time, and waits after a wrong one: a PIN this short could be guessed by trying them all. */
    pair(phoneId: string, attempt: string): Promise<boolean> {
      const check = lastCheck.then(() => {
        if (attempt !== pin()) return false;
        paired.add(phoneId);
        localStorage.setItem(STORAGE_KEYS.pairedPhones, JSON.stringify(Array.from(paired)));
        return true;
      });
      lastCheck = check.then((right) => right || new Promise((resolve) => setTimeout(resolve, WRONG_PIN_MS)));
      return check;
    },
    reset() {
      paired = new Set();
      localStorage.removeItem(STORAGE_KEYS.pairedPhones);
      localStorage.removeItem(STORAGE_KEYS.pin);
      setPin(readPin());
    },
  };
}
export type Pairing = ReturnType<typeof createPairing>;
