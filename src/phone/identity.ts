import { storedId } from '../shared/ids';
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

function deviceName() {
  const device = navigator.userAgent.match(/iPhone|iPad|Android/)?.[0];
  if (device) return device;
  // iPads identify themselves as Macs
  return navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1 ? 'iPad' : 'Computadora';
}

export const phoneName = () => localStorage.getItem(STORAGE_KEYS.phoneName) || deviceName();
export const savePhoneName = (name: string) => localStorage.setItem(STORAGE_KEYS.phoneName, name.trim());
