const CHARACTERS = [
  'Gatito', 'Ardillita', 'Estrella', 'Lucio', 'Yoshi', 'Pandita', 'Pingüino', 'Conejito', 'Ranita', 'Pollito', 'Koala', 'Zorrito',
  'Tortuga', 'Delfín', 'Llamita', 'Osito', 'Abejita', 'Cometa', 'Nube', 'Churro', 'Taquito', 'Mango', 'Galleta', 'Cactus',
];
/** They fit any gender. No colors: each person already gets one, and it could be another. */
const TRAITS = ['Feliz', 'Veloz', 'Valiente', 'Genial', 'Salvaje', 'Elegante', 'Gigante', 'Brillante', 'Estelar', 'Tropical'];

const hashOf = (id: string) => Array.from(id).reduce((sum, letter) => (sum * 33 + letter.charCodeAt(0)) % 1000003, 0);

/** For phones without a name of their own. The same id always gives the same name, so there is nothing to store. */
export function funnyName(id: string) {
  const hash = hashOf(id);
  return `${CHARACTERS[hash % CHARACTERS.length]} ${TRAITS[Math.floor(hash / CHARACTERS.length) % TRAITS.length]}`;
}

const BRANDS: [RegExp, string][] = [
  [/Tizen/, 'TV Samsung'],
  [/Web0S/, 'TV LG'],
  [/BRAVIA/, 'TV Sony'],
  [/\bAFT\w+/, 'Fire TV'],
];
/** The first match wins: Chromecasts and Android TVs may also say Android. */
const TYPES: [RegExp, string][] = [
  [/CrKey/, 'Chromecast'],
  [/TV/, 'TV'],
  [/iPad/, 'iPad'],
  [/iPhone/, 'iPhone'],
  [/Android/, 'Android'],
  [/Macintosh/, 'Mac'],
  [/CrOS/, 'Chromebook'],
  [/Windows|X11/, 'PC'],
];
/** Newer Chrome versions write "K" instead of the model. */
const ANDROID_MODEL = /Android [\d.]+; (?:[a-z]{2}-[a-z]{2}; )?(?!Build\/|K[;)])([^;)]+?)(?: Build\/[^;)]*)?[;)]/i;
const LG_MODEL = /LGE; ([^;)]+)/;

const find = (names: [RegExp, string][], text: string) => names.find(([pattern]) => pattern.test(text))?.[1];

/**
 * Browsers hide the serial number and the name the owner gave the device. Some do tell the model.
 * Without it, a number from the room tells apart two Macs on the same network.
 */
export function deviceName(userAgent: string, modelHint: string, roomId: string) {
  const model = modelHint || (userAgent.match(ANDROID_MODEL) ?? userAgent.match(LG_MODEL))?.[1] || '';
  const brand = find(BRANDS, `${userAgent} ${model}`);
  if (model) return brand ? `${brand} ${model}` : model;
  return `${brand ?? find(TYPES, userAgent) ?? 'TV'} #${10 + (hashOf(roomId) % 90)}`;
}

/** TVs are not always recognizable, but computers are. Linux is left out: some TV browsers pretend to be a Linux computer. */
export const isComputer = (userAgent: string) => /Macintosh|Windows|CrOS/.test(userAgent);

type UserAgentData = { getHighEntropyValues(hints: string[]): Promise<{ model?: string }> };

/** Chrome only gives the model this way, and only on secure pages. */
export async function deviceModel() {
  const { userAgentData } = navigator as Navigator & { userAgentData?: UserAgentData };
  return (await userAgentData?.getHighEntropyValues(['model']))?.model ?? '';
}
