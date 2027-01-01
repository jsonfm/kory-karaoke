import { SURFACES, TILE, type Surface } from '../../src/shared/band/materials';
import { clamp, mix, noise, step, TURN, wrap } from './space';

const grain = (i: number, j: number, k = 0) => {
  const value = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return value - Math.floor(value);
};
const zigzag = (x: number) => Math.abs(wrap(x, 1) - 0.5) * 2;
const NEIGHBORS = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [i, j]));

/** How far a place is from the border between two random cells. */
function cellBorder(u: number, v: number, count: number) {
  const [x, y] = [u * count, v * count];
  const distances = NEIGHBORS.map(([i, j]) => {
    const [cx, cy] = [Math.floor(x) + i, Math.floor(y) + j];
    const [a, b] = [wrap(cx, count), wrap(cy, count)];
    return Math.hypot(cx + 0.1 + 0.8 * grain(a, b) - x, cy + 0.1 + 0.8 * grain(a, b, 5) - y);
  }).sort((a, b) => a - b);
  return distances[1] - distances[0];
}
function ripples(u: number, v: number, count: number) {
  let sum = 0;
  for (let k = 1; k < 5; k++) sum += Math.sin(TURN * (u * Math.round(count * grain(k, 1) + 1) + v * Math.round(count * (grain(k, 2) - 0.5)) + grain(k, 3))) / 4;
  return sum;
}

/** Height of the relief in pixels, and how bright it is there: 1 leaves the color as it is. Every tile repeats without a seam. */
const RELIEFS: Partial<Record<Surface, (u: number, v: number) => [number, number]>> = {
  plain: () => [0, 1],
  weave(u, v) {
    const thread = step(0.25, 0.95, Math.max(zigzag(u * 8 + v * 8), zigzag(u * 8 - v * 8)));
    return [thread * 5, mix(0.72, 1, thread)];
  },
  leather(u, v) {
    const grained = step(0, 0.22, cellBorder(u, v, 13));
    return [grained * 2.6 + ripples(u, v, 4) * 2.2, mix(0.6, 1, grained)];
  },
  denim(u, v) {
    const thread = zigzag(u * 26 + v * 26);
    return [thread * 1.6, mix(0.62, 1.25, thread * (0.7 + 0.3 * grain(Math.floor(u * 64), Math.floor(v * 64))))];
  },
  knurl(u, v) {
    const bump = 1 - Math.max(zigzag(u * 6 + v * 2), zigzag(u * 6 - v * 2));
    return [bump * 22, mix(0.35, 1.1, step(0, 0.5, bump))];
  },
  jersey(u, v) {
    const stitch = zigzag(u * 30) * zigzag(v * 30 + zigzag(u * 30) * 0.5);
    return [stitch * 1.4, mix(0.86, 1, stitch)];
  },
  hair(u, v) {
    const x = u * 9 + 0.25 * Math.sin(TURN * v);
    const strand = wrap(Math.floor(x), 9);
    const bump = Math.sin(wrap(x, 1) * Math.PI) ** 0.7;
    return [bump * 5 * (0.5 + 0.5 * grain(strand, 3)) + Math.sin(TURN * (u * 31 + 0.3 * Math.sin(TURN * v))) * 0.5, mix(0.55, 1.06, bump) * mix(0.86, 1.1, grain(strand, 8))];
  },
  stitches(u, v) {
    const x = Math.abs(u - 0.5);
    const thread = step(0.2, 0.16, x) * step(0.34, 0.3, Math.abs(wrap(v * 4, 1) - 0.5));
    return [thread * 5 - step(0.3, 0.22, x) * 3, mix(mix(0.5, 1, step(0.3, 0.42, x)), 2, thread)];
  },
  zip(u, v) {
    const tooth = step(0.36, 0.3, Math.abs(wrap(wrap(v * 8, 1) + (u < 0.5 ? 0 : 0.5), 1) - 0.5)) * step(0.38, 0.33, Math.abs(u - 0.5));
    return [tooth * 7, mix(0.12, 1, tooth)];
  },
  curls(u, v) {
    const count = 7;
    const [x, y] = [u * count, v * count];
    const [curl, next] = NEIGHBORS.map(([i, j]) => {
      const [cx, cy] = [Math.floor(x) + i, Math.floor(y) + j];
      const [a, b] = [wrap(cx, count), wrap(cy, count)];
      const [dx, dy] = [x - cx - 0.2 - 0.6 * grain(a, b), y - cy - 0.2 - 0.6 * grain(a, b, 5)];
      return { away: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) * (grain(a, b, 3) < 0.5 ? 1 : -1) };
    }).sort((a, b) => a.away - b.away);
    const spiral = 0.5 + 0.5 * Math.sin(curl.away * 15 - curl.angle);
    const gap = step(0, 0.3, next.away - curl.away);
    return [(spiral * 4 + (1 - curl.away) * 7) * mix(0.4, 1, gap), mix(0.45, 1.15, gap * (0.45 + 0.55 * spiral))];
  },
};

/** Discs in rows, each one tilted its own way. */
function sequin(u: number, v: number): [number, number, number] {
  const rows = 12;
  const first = Math.floor(v * rows);
  const [over, under] = [first + 1, first].map((row) => {
    const shift = wrap(row, 2) * 0.5;
    const column = Math.floor(u * 10 - shift + 0.5);
    return { row: wrap(row, rows), column: wrap(column, 10), away: Math.hypot(u * 10 - shift - column, (v * rows - row) * 0.84 + 0.1) };
  });
  const { row, column, away } = over.away < 0.6 ? over : under;
  return [(grain(column, row) - 0.5) * 0.62, (grain(column, row, 2) - 0.5) * 0.62 - 0.12, mix(0.3, 1, step(0.6, 0.5, away)) * mix(0.8, 1.1, grain(column, row, 7))];
}

/** The color between the two of an eye, how dark it is, and its bright spots. */
function iris(u: number, v: number): [number, number, number] {
  const [x, y] = [(u - 0.5) * 2.13, (v - 0.5) * 2.13];
  const away = Math.hypot(x, y);
  const [dx, dy] = [x / away, y / away];
  const wide = noise(dx * 7 + 9, dy * 7 + 9, away * 1.4) * 0.5 + 0.5;
  const fine = noise(dx * 26 + 40, dy * 26 + 40, away * 2.2) * 0.5 + 0.5;
  return [step(0.25, 0.75, wide * 0.5 + fine * 0.5), mix(1, 0.2, step(0.72, 1, away + 0.05 * fine)), step(0.74, 0.5, away) * fine];
}

/** The tiles, from top to bottom. Red and green are the slope, and blue the brightness, up to 2. */
export function drawSurfaces(pixels: Uint8ClampedArray) {
  SURFACES.forEach((surface, tile) => {
    const relief = RELIEFS[surface];
    for (let y = 0; y < TILE; y++)
      for (let x = 0; x < TILE; x++) {
        const [u, v] = [(x + 0.5) / TILE, (y + 0.5) / TILE];
        let color = surface === 'iris' ? iris(u, v) : sequin(u, v);
        if (relief) {
          const [height, bright] = relief(u, v);
          color = [(height - relief(u + 1 / TILE, v)[0]) * 0.5, (height - relief(u, v + 1 / TILE)[0]) * 0.5, bright];
        }
        if (surface !== 'iris') {
          const length = Math.hypot(color[0], color[1], 1);
          color = [(color[0] / length) * 0.5 + 0.5, (color[1] / length) * 0.5 + 0.5, color[2] / 2];
        }
        pixels.set([...color.map((value) => clamp(value) * 255), 255], ((tile * TILE + y) * TILE + x) * 4);
      }
  });
}
