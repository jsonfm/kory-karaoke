import { expect, test } from 'vitest';
import { pickLanguage } from './language';

test.each([
  [['es-MX', 'en-US'], 'es'],
  [['en-GB', 'es'], 'en'],
  [['fr-FR', 'es', 'en'], 'es'],
  [['ja'], 'en'],
  [[], 'en'],
])('a browser that prefers %j gets %s', (preferred, language) => {
  expect(pickLanguage(preferred)).toBe(language);
});
