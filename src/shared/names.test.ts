import { expect, test } from 'vitest';
import { NAME_LENGTH } from './ids';
import { deviceName, funnyName } from './names';

const ids = Array.from({ length: 2000 }, (_, index) => `phone${index}`);

test.each(['es', 'en'] as const)('funny names in %s vary and fit where people type theirs', (language) => {
  const names = new Set(ids.map((id) => funnyName(id, language)));
  expect(names.size).toBeGreaterThan(200);
  for (const name of names) expect(name.length).toBeLessThanOrEqual(NAME_LENGTH);
});

const chrome = (system: string) => `Mozilla/5.0 (${system}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/88.0.4324.152 Safari/537.36`;

test.each([
  [chrome('SMART-TV; LINUX; Tizen 6.0'), '', 'TV Samsung #90'],
  [chrome('Web0S; Linux/SmartTV'), '', 'TV LG #90'],
  [`${chrome('Web0S; Linux/SmartTV')} LG Browser/8.00.00 (LGE; 49LJ550V; 03.01.15; 1; DTV_W17H)`, '', 'TV LG 49LJ550V'],
  [chrome('Linux; Android 9; BRAVIA 4K GB Build/PTT1.190515.001'), '', 'TV Sony BRAVIA 4K GB'],
  [chrome('Linux; Android 11; CSV4K'), '', 'CSV4K'],
  [chrome('Linux; Android 10; K'), 'CSV4K', 'CSV4K'],
  [chrome('Linux; Android 10; K'), '', 'Android #90'],
  [`${chrome('Linux; Android 12.0; Build/STTL.240206.002')} CrKey/1.56.500000`, '', 'Chromecast #90'],
  [chrome('Macintosh; Intel Mac OS X 10_15_7'), '', 'Mac #90'],
  [chrome('Windows NT 10.0; Win64; x64'), '', 'PC #90'],
  ['Something else', '', 'TV #90'],
])('%s with model "%s" is %s', (userAgent, model, name) => {
  expect(deviceName(userAgent, model, 'ROOM', 'es')).toBe(name);
});

test('the brand of a TV goes where each language puts it', () => {
  expect(deviceName(chrome('SMART-TV; LINUX; Tizen 6.0'), '', 'ROOM', 'en')).toBe('Samsung TV #90');
});
