import { smallCover, type Song } from '../game/songs';

export type Color = [number, number, number];
export const PALETTE_SIZE = 4;

const DEFAULT: Color[] = [
  [0.42, 0.1, 0.16],
  [0.5, 0.22, 0.08],
  [0.16, 0.1, 0.3],
  [0.08, 0.16, 0.32],
];
const SAMPLE = 32;
/** Below this limit, white text is always readable on top. */
const MAX_LUMINANCE = 0.13;

const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]: Color) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
const distance = (a: Color, b: Color) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function darken(color: Color): Color {
  let result = color;
  while (luminance(result) > MAX_LUMINANCE) result = result.map((value) => value * 0.94) as Color;
  return result;
}

/** The most common and vivid colors, all distinct from each other. */
export function pickColors(pixels: Uint8ClampedArray): Color[] {
  const buckets = new Map<number, { sum: Color; count: number }>();
  for (let i = 0; i < pixels.length; i += 4) {
    const key = ((pixels[i] >> 5) << 6) | ((pixels[i + 1] >> 5) << 3) | (pixels[i + 2] >> 5);
    const bucket = buckets.get(key) ?? { sum: [0, 0, 0], count: 0 };
    for (let channel = 0; channel < 3; channel++) bucket.sum[channel] += pixels[i + channel] / 255;
    bucket.count++;
    buckets.set(key, bucket);
  }
  const ranked = [...buckets.values()]
    .map(({ sum, count }) => {
      const color = sum.map((value) => value / count) as Color;
      const vividness = Math.max(...color) - Math.min(...color);
      return { color: darken(color), score: Math.sqrt(count) * (0.05 + vividness * vividness) };
    })
    .sort((a, b) => b.score - a.score);

  const picked: Color[] = [];
  for (const { color } of ranked) {
    if (picked.length === PALETTE_SIZE) break;
    if (picked.every((other) => distance(other, color) > 0.16)) picked.push(color);
  }
  for (let i = 0; picked.length < PALETTE_SIZE; i++) picked.push(picked[i].map((value) => value * 0.55) as Color);
  return picked;
}

export function songPalette(song: Song | null): Promise<Color[]> {
  if (!song) return Promise.resolve(DEFAULT);
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onerror = () => resolve(DEFAULT);
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SAMPLE;
      const context = canvas.getContext('2d')!;
      const side = image.height;
      context.drawImage(image, (image.width - side) / 2, 0, side, side, 0, 0, SAMPLE, SAMPLE);
      resolve(pickColors(context.getImageData(0, 0, SAMPLE, SAMPLE).data));
    };
    image.src = smallCover(song);
  });
}
