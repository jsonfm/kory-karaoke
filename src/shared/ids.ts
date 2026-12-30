const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export const ROOM_CODE_LENGTH = 6;

function randomId(length: number) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join('');
}

export function storedId(key: string, length: number) {
  const saved = localStorage.getItem(key);
  if (saved) return saved;
  const id = randomId(length);
  localStorage.setItem(key, id);
  return id;
}
