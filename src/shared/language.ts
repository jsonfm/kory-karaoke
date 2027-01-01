import { createSignal } from 'solid-js';
import { en } from './texts/en';
import { es } from './texts/es';

export type AppLanguage = 'es' | 'en';
/** Each one in its own language, so people recognize theirs in any other. */
export const LANGUAGE_NAMES: Record<AppLanguage, string> = { es: 'Español', en: 'English' };

/** The first one the app speaks, in the order the browser prefers them. */
export const pickLanguage = (preferred: readonly string[]) =>
  preferred.map((tag) => tag.split('-')[0]).find((code): code is AppLanguage => code in LANGUAGE_NAMES) ?? 'en';

/** What this device speaks, whatever the room does. Bun, which runs the tests, has no languages. */
export const deviceLanguage = pickLanguage(navigator.languages ?? []);

/** A phone follows its own device until it joins a room. Then the TV decides for everyone. */
export const [language, setLanguage] = createSignal<AppLanguage>(deviceLanguage);

/** The texts of the app. Call it where the text is shown, so it changes with the language. */
export const t = () => (language() === 'es' ? es : en);
