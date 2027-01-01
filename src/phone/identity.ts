import { storedId } from '../shared/ids';
import { deviceLanguage } from '../shared/language';
import { funnyName } from '../shared/names';
import { STORAGE_KEYS } from '../shared/storageKeys';

/**
 * On iPhone, a page opened from the home screen cannot see what Safari stored, so the URL carries the identity there.
 * A regular tab ignores it: sharing the link does not share control.
 */
export function phoneId() {
  const url = new URL(location.href);
  const inherited = (navigator as Navigator & { standalone?: boolean }).standalone && url.searchParams.get('tel');
  const id = inherited || storedId(STORAGE_KEYS.phoneId, 12);
  url.searchParams.set('tel', id);
  history.replaceState(null, '', url.href);
  return id;
}

export const phoneName = () => localStorage.getItem(STORAGE_KEYS.phoneName) || funnyName(phoneId(), deviceLanguage);
export const savePhoneName = (name: string) => localStorage.setItem(STORAGE_KEYS.phoneName, name.trim());

/** The color of the singer they chose last. */
export const favorite = () => localStorage.getItem(STORAGE_KEYS.favorite) ?? undefined;
export const saveFavorite = (color: string) => localStorage.setItem(STORAGE_KEYS.favorite, color);

const readTokens = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.pairTokens) ?? '{}');
  } catch {
    return {};
  }
};

/** The secret this phone keeps for each TV it has entered, so it skips the PIN next time. */
export const pairToken = (roomId: string): string | undefined => readTokens()[roomId];
export const savePairToken = (roomId: string, token: string) =>
  localStorage.setItem(STORAGE_KEYS.pairTokens, JSON.stringify({ ...readTokens(), [roomId]: token }));
