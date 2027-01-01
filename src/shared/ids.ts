const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const DIGITS = '0123456789';
export const ROOM_CODE_LENGTH = 6;
export const PIN_LENGTH = 6;
export const TOKEN_LENGTH = 32;
/** Of a person or a TV. */
export const NAME_LENGTH = 20;

function randomId(length: number, alphabet: string) {
  const values = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join('');
}

/** A saved id of another length comes from an older version, so it is replaced. */
export function storedId(key: string, length: number, alphabet = ALPHABET) {
  const saved = localStorage.getItem(key);
  if (saved?.length === length) return saved;
  const id = randomId(length, alphabet);
  localStorage.setItem(key, id);
  return id;
}

export const storedPin = (key: string) => storedId(key, PIN_LENGTH, DIGITS);

/** The secret the TV gives a phone once it enters the PIN, so later messages prove who they are without the PIN. */
export const makeToken = () => randomId(TOKEN_LENGTH, ALPHABET);
