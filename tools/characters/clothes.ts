import { CatmullRomCurve3, CylinderGeometry, Matrix4, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { GOLD } from './hair';
import { color, lit, place, star, turned, type MeshBuilder, type Paint } from './mesh';
import {
  add, around, clamp, cross, ellipsoid, join, keep, lerp, limb, mix, noise, noiseAt, normalOf, onCircle, random, reach, roundBox, scale, step, sub, TURN, unit,
  type Shape, type Vec,
} from './space';

const { min, max, abs, hypot, sin, cos, PI } = Math;

const SIDES = [-1, 1];
const STEEL = color('#dfe2ea');
const WHITE = color('#fff8ea');
const NO_TILES = (): [number, number] => [0, 0];
/** Cloth wrapped around the body, and cloth cut flat. */
const wrapped = (radius: number, size: number) => (p: Vec): [number, number] => [(around(p) * radius) / size, p[1] / size];
const flatCut = (tiles: number) => (p: Vec): [number, number] => [p[0] * tiles, p[1] * tiles];

/** The handle of the microphone: everything else is worn over it. */
const trunk: Shape = (p) => limb(p, [0, 1.2, 0], [0, 0.55, 0], 0.5, 0.35);
const shirt: Shape = (p) => keep(keep(trunk(p) - 0.03, 0.64 - p[1], 0.02), p[1] - 1.4, 0.03);
const shirtFront: Shape = (p) => keep(shirt(p), 0.2 - p[2], 0.02);
const trousers = (flare = 0): Shape => (p) => {
  const q: Vec = [abs(p[0]), p[1], p[2]];
  const folds = 0.012 * sin(p[1] * 46 + 4 * noise(p[0] * 5, p[1] * 3, p[2] * 5)) * step(0.5, 0.2, p[1]);
  const leg = keep(limb(q, [0.19, 0.5, 0], [0.255, 0.22, 0.02], 0.18, 0.165 + flare) + folds, 0.2 - p[1], 0.02);
  return join(leg, keep(keep(trunk(p) - 0.02, p[1] - 0.7, 0.03), 0.42 - p[1], 0.06), 0.05);
};
const legs = trousers();
/** Good enough to shade what is above them. */
const roundLegs: Shape = (p) => limb([abs(p[0]), p[1], p[2]], [0.19, 0.5, 0], [0.255, 0.22, 0.02], 0.16, 0.15);

/** Half of the opening of a jacket at each height. */
type Opening = (y: number) => number;
const suitOpening: Opening = (y) => 0.012 + 0.29 * step(0.8, 1.42, y) + 0.05 * step(0.74, 0.56, y);
const leatherOpening: Opening = (y) => 0.07 + 0.25 * step(0.66, 1.4, y);
const openFront = (shape: number, p: Vec, opening: Opening, soft: number) => keep(shape, -max(abs(p[0]) - opening(p[1]), -p[2]), soft);

const blazer: Shape = (p) => {
  const folds = 0.006 * sin(p[1] * 16 + 3 * noise(p[0] * 3, p[1] * 2, p[2] * 3)) * step(1.1, 0.8, p[1]) + 0.007 * noiseAt(p, 4);
  const flare = 0.05 * step(0.8, 0.5, p[1]);
  const coat = keep(keep(trunk([p[0], max(p[1], 0.62), p[2]]) - 0.09 - flare + folds, 0.53 - p[1], 0.03), p[1] - 1.43, 0.05);
  return openFront(coat, p, suitOpening, 0.025);
};
const leatherJacket: Shape = (p) => {
  const folds = 0.012 * sin(p[1] * 21 + 3.2 * noise(p[0] * 3, p[1] * 2, p[2] * 3)) * step(1.15, 0.75, p[1]) + 0.012 * noiseAt(p, 4);
  const coat = keep(keep(trunk(p) - 0.085 + folds, 0.72 - p[1], 0.03), p[1] - 1.43, 0.05);
  const hem = keep(abs(trunk(p) - 0.1) - 0.022, abs(p[1] - 0.75) - 0.04, 0.02);
  return openFront(join(coat, hem, 0.02), p, leatherOpening, 0.03);
};
const lapels = (opening: Opening): Shape => (p) => {
  const [x, edge] = [abs(p[0]), opening(p[1])];
  const width = 0.21 * step(0.78, 1.16, p[1]);
  const notch = max(abs(p[1] - 1.2 - (x - edge) * 0.5) - 0.024 - 0.1 * max(0, x - edge - 0.09), edge + 0.09 - x);
  let fold = keep(keep(abs(trunk(p) - 0.128 - 0.03 * step(0, 0.2, x - edge)) - 0.019, x - edge - width, 0.018), edge - 0.01 - x, 0.018);
  fold = keep(keep(keep(fold, -p[2] + 0.05, 0.02), p[1] - 1.41, 0.03), 0.8 - p[1], 0.02);
  return keep(fold, -notch, 0.012);
};
const suitLapels = lapels(suitOpening);
const leatherLapels = lapels(leatherOpening);
const shirtCollar: Shape = (p) => {
  const [x, y] = [abs(p[0]), p[1]];
  const outline = max(y - 1.4, 0.035 - x - (1.38 - y) * 0.25, (1.16 - y) * 0.8 + abs(x - 0.2) * 0.75 - 0.02);
  return keep(keep(abs(trunk(p) - 0.07) - 0.016, outline, 0.014), 0.1 - p[2], 0.02);
};

const nearest = (...shapes: Shape[]): Shape => (p) => min(...shapes.map((shape) => shape(p)));
/** The point of a shape that is seen from the front at this place. */
const inFront = (shape: Shape, x: number, y: number) => reach(shape, [x, y, 1.3], [0, 0, -1]);

type Shoes = { main: string; sole: string; line: string; lace: string; polished?: boolean };
/** Sneakers, or polished shoes without a white toe. */
function wearShoes(body: MeshBuilder, { main, sole, line, lace, polished = false }: Shoes) {
  const shoe: Shape = (p) => keep(keep(join(ellipsoid(p, [0, 0.1, 0.1], [0.2, 0.17, 0.33]), limb(p, [0, 0.1, -0.06], [0, 0.25, -0.07], 0.165, 0.145), 0.1), 0.06 - p[1], 0.02), p[1] - 0.31, 0.03);
  const toe: Shape = (p) => keep(keep(shoe(p) - 0.014, 0.27 - p[2], 0.02), 0.06 - p[1], 0.01);
  const uv = (p: Vec): [number, number] => [p[0] * 2, p[2] * 2];
  const shade = (p: Vec) => mix(0.5, 1, step(0, 0.14, p[1])) * (p[1] > 0.22 ? 0.75 : 1);
  const outline = (angle: number, grow: number, y: number): Vec => [sin(angle) * (0.2 + grow + 0.015 * cos(angle)), y, cos(angle) * (0.36 + grow) + 0.06];
  for (const side of SIDES) {
    const at = turned([side * 0.27, 0, 0.06], [0, side * 0.3, 0]);
    body.solid(shoe, [-0.3, 0, -0.35], [0.3, 0.5, 0.52], 0.025, 300, { color: color(main), light: polished ? 'gloss' : 'skin', uv, at, shade });
    if (!polished) body.solid(toe, [-0.3, 0.02, 0.14], [0.3, 0.34, 0.52], 0.022, 110, { color: color(sole), light: 'gloss', uv, at, shade });
    const edge = [[-0.06, 0.11], [0.012, 0.112], [0.022, 0.1], [0.022, 0.012], [0.01, 0]];
    body.sheet((u, v) => {
      const x = clamp(v) * 4;
      const i = min(3, Math.floor(x));
      return outline(u * TURN, mix(edge[i][0], edge[i + 1][0], x - i), mix(edge[i][1], edge[i + 1][1], x - i));
    }, 28, 4, { color: color(sole), light: 'gloss', at, flip: true, shade });
    body.sheet((u, v) => outline(u * TURN, 0.0245, 0.075 - 0.018 * v), 28, 1, { color: color(line), at, flip: true, shade: lit });
    for (let i = 0; i < 3; i++)
      for (const way of SIDES) {
        const path = [0, 0.33, 0.66, 1].map((t) => add(reach(shoe, [mix(-0.085, 0.085, t) * way, 0.6, 0.15 - i * 0.068 + t * 0.04], [0, -1, 0]), [0, 0.012, 0]));
        body.strand(path, 0.016, { rings: 5, sides: 5, color: color(lace), out: () => [0, 1, 0], at, shade: () => 0.95 });
      }
  }
}

const wearLegs = (body: MeshBuilder, shape: Shape, paint: Paint, target = 560) =>
  body.solid(shape, [-0.56, 0.15, -0.5], [0.56, 0.76, 0.5], 0.03, target, { surface: 'jersey', depth: 0.8, uv: wrapped(0.45, 0.6), ...paint });
const wearShirtFront = (body: MeshBuilder, paint: Paint) =>
  body.solid(shirtFront, [-0.45, 0.6, 0.1], [0.45, 1.5, 0.65], 0.035, 130, { uv: flatCut(1.6), ...paint });
const wearLapels = (body: MeshBuilder, shape: Shape, paint: Paint & { uv: (p: Vec) => [number, number] }) => body.solid(shape, [-0.7, 0.75, -0.02], [0.7, 1.5, 0.8], 0.016, 520, paint);

/** What a singer wears on the body. `shape` is what blocks the light. */
export type Outfit = { shape: Shape; wear(body: MeshBuilder): void };

/** A suit with a star on the lapel. */
function suit(look: { cloth: string; shirt: string; trousers: string; button: string; stud: string; flare?: number; lapels: Paint & { uv: (p: Vec) => [number, number] }; shoes: Shoes; bowTie?: boolean }): Outfit {
  const pants = trousers(look.flare);
  return {
    shape: nearest(blazer, suitLapels, shirt, pants),
    wear(body) {
      body.solid(blazer, [-0.8, 0.45, -0.78], [0.8, 1.55, 0.8], 0.03, 1500, { color: color(look.cloth), surface: 'jersey', depth: 1.5, uv: wrapped(0.55, 0.55) });
      wearLapels(body, suitLapels, look.lapels);
      wearShirtFront(body, { color: color(look.shirt) });
      body.solid(shirtCollar, [-0.45, 1.05, 0.1], [0.45, 1.5, 0.75], 0.014, 260, { color: color(look.shirt), uv: NO_TILES });
      wearLegs(body, pants, { color: color(look.trousers) }, 620);

      const button = (shape: Shape, x: number, y: number, radius: number, paint: Vec) => {
        const p = inFront(shape, x, y);
        body.ready(new SphereGeometry(radius, 12, 5, 0, TURN, 0, 1.6).rotateX(PI / 2).scale(1, 1, 0.5), { color: paint, light: 'gloss', at: place(p, normalOf(shape, p, 0.02)), shade: lit });
      };
      button(blazer, 0.055, 0.8, 0.032, color(look.button));
      if (look.bowTie) {
        const z = inFront(shirt, 0, 1.24)[2] + 0.06;
        const satin = { ...look.lapels, shade: () => 0.95 };
        for (const side of SIDES) {
          const wing: Shape = (p) => {
            const x = p[0] * side;
            const height = mix(0.03, 0.088, step(0.02, 0.15, x));
            const thickness = 0.034 - 0.012 * cos(p[1] * 40) * step(0.16, 0.03, x);
            return keep(keep(keep(abs(p[1]) - height, x - 0.175 - 0.02 * cos(p[1] * 20), 0.02), -x, 0.01), abs(p[2] + 0.12 * x * x) - thickness, 0.025) * 0.8;
          };
          body.solid(wing, [-0.24, -0.14, -0.1], [0.24, 0.14, 0.1], 0.012, 200, { ...satin, color: color('#101018'), at: place([0, 1.235, z]) });
        }
        body.solid((p) => roundBox(p, [0.036, 0.042, 0.045], 0.018), [-0.08, -0.08, -0.08], [0.08, 0.08, 0.08], 0.012, 90, { ...satin, color: color('#16161f'), at: place([0, 1.235, z + 0.008]), shade: lit });
      } else button(blazer, 0.06, 0.66, 0.032, color(look.button));
      button(shirt, 0, look.bowTie ? 1.07 : 1.12, 0.017, color(look.stud));
      button(shirt, 0, look.bowTie ? 0.94 : 0.97, 0.017, color(look.stud));

      const pin = inFront(suitLapels, -(suitOpening(1.12) + 0.1), 1.12);
      const direction = normalOf(suitLapels, pin, 0.02);
      body.ready(star(0.05, 0.012, 0.01), { color: GOLD, light: 'metal', at: place(add(pin, direction, 0.016), direction), shade: lit });
      wearShoes(body, look.shoes);
    },
  };
}

const gala = suit({
  cloth: '#1d1e29', shirt: '#fbf9f5', trousers: '#1a1b25', button: '#08080c', stud: '#08080c', bowTie: true,
  lapels: { color: color('#0d0d14'), light: 'hair', uv: NO_TILES },
  shoes: { main: '#0b0b10', sole: '#15151c', line: '#15151c', lace: '#22222c', polished: true },
});
const disco = suit({
  cloth: '#ece6da', shirt: '#6a2bc2', trousers: '#e6dfd2', button: '#1c1a26', stud: '#ffd66b', flare: 0.05,
  lapels: { color: color('#fffaf0'), surface: 'jersey', depth: 1.5, uv: flatCut(1.8) },
  shoes: { main: '#6a2bc2', sole: '#f3efe6', line: '#6a2bc2', lace: '#f3efe6' },
});

/** A ring around the waist, as thick as a cord. */
const cord = (radius: number, y: number, wide: number, high: number) => (v: number): [number, number] => [radius + wide * cos(v * TURN), y + high * sin(v * TURN)];

type Skirt = (angle: number, y: number) => number;
const dress = (skirt: Skirt, hem: number): Shape => (p) => max((hypot(p[0], p[2]) - skirt(around(p), p[1])) * 0.8, hem - p[1], p[1] - 1.36);
function wearDress(body: MeshBuilder, skirt: Skirt, hem: number, paint: { color: Vec; rows: number; tiles: number; inside: number }) {
  body.sheet((u, v) => {
    const [angle, y] = [(u - 0.5) * TURN, mix(1.36, hem, v)];
    return onCircle(angle, skirt(angle, y), y);
  }, 72, paint.rows, { color: paint.color, light: 'metal', surface: 'sequins', repeat: [7, paint.tiles], flip: true });
  body.band((v) => [paint.inside - 0.01 - 0.3 * v, hem], 8, { color: [0.02, 0.012, 0.01] });
  body.band((v) => [0.475 + 0.02 * sin(v * PI), 1.38 - 0.05 * v], 8, { color: GOLD, light: 'metal' });
}

const shortSkirt = (y: number) => mix(0.475, 0.4, step(1.35, 0.92, y)) + 0.46 * step(0.95, 0.3, y) ** 1.25;
const goldDress: Skirt = (angle, y) => shortSkirt(y) + 0.05 * step(0.9, 0.3, y) * sin(angle * 8);
const balada: Outfit = {
  shape: dress(goldDress, 0.3),
  wear(body) {
    wearDress(body, goldDress, 0.3, { color: GOLD, rows: 18, tiles: 2.6, inside: shortSkirt(0.3) });
    const foot: Shape = (p) => keep(join(ellipsoid(p, [0, 0.1, 0.1], [0.15, 0.16, 0.31]), limb(p, [0, 0.1, -0.1], [0, 0.22, -0.08], 0.12, 0.1), 0.08), -p[1], 0.02);
    for (const side of SIDES) {
      const at = turned([side * 0.23, 0, 0.08], [0, side * 0.22, 0]);
      body.solid(foot, [-0.25, -0.02, -0.35], [0.25, 0.4, 0.5], 0.025, 260, { color: GOLD, light: 'metal', at, uv: NO_TILES });
      body.strand([[0, 0.22, -0.07], [0, 0.6, -0.07]], 0.1, { rings: 3, sides: 10, color: color('#a07cff'), skin: 1, at });
    }
  },
};

const longDress: Skirt = (angle, y) => mix(0.48, 0.385, step(1.36, 1, y)) + 0.045 * step(1, 0.7, y) + 0.34 * step(0.62, -0.12, y) ** 1.5 + 0.05 * step(0.5, 0, y) * sin(angle * 8);
/** From the back of the neck to the front, and then down. */
const boaPath = Array.from({ length: 70 }, (_, i): Vec => {
  const t = i / 69;
  if (t < 0.7) {
    const angle = mix(0.45, TURN + 0.2, t / 0.7);
    return [sin(angle) * 0.6, 1.2 - 0.05 * cos(angle), cos(angle) * 0.58];
  }
  const down = (t - 0.7) / 0.3;
  return [mix(0.12, 0.36, step(0, 0.4, down)), mix(1.15, 0.42, down), mix(0.6, 0.66, down) + 0.02 * sin(down * 9)];
});
const boa: Shape = (p) => (min(...boaPath.map((q) => hypot(...sub(p, q)))) - 0.135 - 0.055 * noiseAt(p, 8) - 0.03 * noiseAt(p, 19)) * 0.7;
const cabaret: Outfit = {
  shape: dress(longDress, 0.025),
  wear(body) {
    wearDress(body, longDress, 0.025, { color: color('#16c98a'), rows: 26, tiles: 3.3, inside: 0.68 });
    const pink = color('#ffe3ee');
    body.solid(boa, [-0.9, 0.2, -0.9], [0.9, 1.45, 1], 0.024, 4200, { color: (p) => lerp(pink, [1, 1, 1], 0.5 + 0.5 * noiseAt(p, 8)), uv: NO_TILES });
  },
};

const pop: Outfit = {
  shape(p) {
    const away = hypot(p[0], p[2]);
    return min(max(away - 0.47, 0.9 - p[1], p[1] - 1.38), max((away - mix(1, 0.42, step(0.58, 0.98, p[1]))) * 0.6, 0.58 - p[1], p[1] - 1));
  },
  wear(body) {
    const yellow = color('#ffd23e');
    const ring = (outline: (angle: number, v: number) => [number, number], columns: number, rows: number, paint: Parameters<MeshBuilder['sheet']>[3]) =>
      body.sheet((u, v) => {
        const angle = (u - 0.5) * TURN;
        const [radius, y] = outline(angle, v);
        return onCircle(angle, radius, y);
      }, columns, rows, paint);
    ring((_, v) => [mix(0.475, 0.415, clamp(v) ** 0.8) + 0.012 * sin(v * PI), mix(1.44, 0.93, v)], 40, 6, { color: yellow, surface: 'jersey', depth: 1.4, repeat: [5, 1], flip: true, shade: (p) => mix(1, 0.6, step(1.24, 1.4, p[1])) });
    for (let k = 0; k < 3; k++)
      for (const flip of [true, false])
        ring((angle, v) => [mix(0.38, 1.02 - 0.1 * k, clamp(v)), 0.97 - 0.03 * k - (0.24 + 0.11 * k) * clamp(v) ** 1.5 + 0.05 * v * v * sin(angle * (10 + k * 2) + k)], 84, 4, { color: color(k % 2 ? '#ffb6e2' : '#ff7cc8'), flip, shade: () => (flip ? 0.9 : 0.45) });
    body.band(cord(0.445, 0.955, 0.022, 0.05), 8, { color: color('#8d3df0'), light: 'gloss', shade: () => 0.95 });
    body.ready(star(0.1, 0.02, 0.018), { color: yellow, light: 'gloss', at: place([0, 0.955, 0.49], [0, 0.05, 1]), shade: lit });
    wearLegs(body, legs, { color: color('#6a2bb8') });
    wearShoes(body, { main: '#ff5fb4', sole: '#ffffff', line: '#ffd23e', lace: '#ffffff' });
  },
};

/** A flat print that follows the cloth. `outline` gives its radius in each direction. */
function print(body: MeshBuilder, cloth: Shape, p: Vec, normal: Vec, outline: (angle: number) => number, corners: number, paint: Vec, height: number) {
  const x = unit(cross(abs(normal[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], normal));
  const y = cross(normal, x);
  const points: Vec[] = [];
  const normals: Vec[] = [];
  const triangles: number[] = [];
  for (let i = 0; i <= corners; i++) {
    const angle = (i / corners) * TURN;
    const radius = i ? outline(angle) : 0;
    let q = add(add(p, x, cos(angle) * radius), y, sin(angle) * radius);
    for (let round = 0; round < 4; round++) q = add(q, normalOf(cloth, q, 0.01), -cloth(q) * 0.9);
    const up = normalOf(cloth, q, 0.03);
    points.push(add(q, up, height));
    normals.push(up);
    if (i) triangles.push(0, i, (i % corners) + 1);
  }
  body.put(points, normals, points.map(NO_TILES), triangles, { color: paint, shade: () => 0.95 });
}
function flower(body: MeshBuilder, cloth: Shape, p: Vec, normal: Vec, seed: number, size: number) {
  const turn = random(seed) * 6;
  print(body, cloth, p, normal, (angle) => size * (0.55 + 0.45 * abs(cos(2.5 * (angle + turn)))), 30, color(['#fff3df', '#ffb02e', '#ff6f91'][seed % 3]), 0.007);
  print(body, cloth, p, normal, () => size * 0.24, 8, color(seed % 3 === 1 ? '#c2362b' : '#f08a1d'), 0.012);
}
/** The flowers of a short sleeve that goes up from the origin. */
export function printSleeve(arm: MeshBuilder, sleeve: Shape, length: number, side: number) {
  [[0.2, 0.6], [0.52, 2.2], [0.62, 0.2], [0.3, 3.6], [0.56, 4.6]].forEach(([height, angle], i) =>
    flower(arm, sleeve, [cos(angle) * 0.24, height * length, sin(angle) * 0.24], [cos(angle), 0, sin(angle)], i + (side > 0 ? 1 : 4), 0.085));
}
const tropical: Outfit = {
  shape: nearest((p) => limb(p, [0, 1.2, 0], [0, 0.62, 0], 0.52, 0.37), roundLegs),
  wear(body) {
    body.solid(blazer, [-0.8, 0.45, -0.78], [0.8, 1.55, 0.8], 0.03, 1400, { color: color('#0fa08c'), surface: 'jersey', depth: 1.2, uv: wrapped(0.55, 0.55) });
    body.solid((p) => keep(suitLapels(p), 1.13 - p[1], 0.02), [-0.7, 1.05, -0.02], [0.7, 1.5, 0.8], 0.016, 300, { color: color('#15bda5'), surface: 'jersey', uv: flatCut(1.8) });
    wearShirtFront(body, { color: color('#ff6a2b'), surface: 'jersey' });
    wearLegs(body, legs, { color: color('#f4e9d2') });
    let seed = 0;
    for (const [y, count, turn] of [[1.25, 7, 0.2], [1.03, 9, 0], [0.8, 9, 0.35], [0.62, 9, 0.05]])
      for (let k = 0; k < count; k++) {
        const angle = ((k + turn) / count) * TURN + 0.3 * (random(seed) - 0.5);
        seed++;
        // The front is open
        if (cos(angle) > cos(0.62)) continue;
        const p = reach(blazer, onCircle(angle, 1.2, y + 0.05 * (random(seed + 30) - 0.5)), onCircle(angle, -1, 0));
        flower(body, blazer, p, normalOf(blazer, p, 0.03), seed, 0.085 + 0.03 * random(seed + 9));
      }
    for (const [x, y] of [[-0.42, 1.02], [0.4, 0.96], [-0.36, 0.76], [0.4, 0.72]]) {
      seed++;
      const p = inFront(blazer, x, y);
      flower(body, blazer, p, normalOf(blazer, p, 0.03), seed, 0.105);
    }
    wearShoes(body, { main: '#ffc62e', sole: '#fff8ea', line: '#e8452f', lace: '#fff8ea' });
  },
};

const rockera: Outfit = {
  shape: nearest(leatherJacket, leatherLapels, shirt, legs),
  wear(body) {
    const [ink, jeans] = [color('#1a161e'), color('#2b2738')];
    body.solid(leatherJacket, [-0.75, 0.6, -0.72], [0.75, 1.55, 0.75], 0.03, 1500, { color: ink, light: 'leather', surface: 'leather', uv: wrapped(0.55, 0.5) });
    wearLapels(body, leatherLapels, { color: color('#c81f5f'), light: 'leather', surface: 'leather', uv: flatCut(2) });
    wearShirtFront(body, { color: color('#f3efe6'), surface: 'jersey' });
    body.solid(legs, [-0.56, 0.15, -0.5], [0.56, 0.76, 0.5], 0.03, 620, { color: jeans, surface: 'denim', depth: 0.8, uv: wrapped(0.45, 0.55) });

    /** A ribbon that lies on a shape along these places of its front. */
    const ribbon = (shape: Shape, places: [number, number][], height: number, width: number, paint: Parameters<MeshBuilder['sheet']>[3]) => {
      const curve = new CatmullRomCurve3(places.map(([x, y]) => new Vector3(...add(inFront(shape, x, y), [0, 0, height]))));
      const at = (t: number) => curve.getPoint(clamp(t)).toArray() as Vec;
      body.sheet((u, v) => add(at(v), cross(unit(sub(at(v + 0.02), at(v - 0.02))), unit([at(v)[0], 0, at(v)[2]])), (u - 0.5) * width), 1, places.length * 2, paint);
    };
    const studded = nearest(leatherLapels, leatherJacket);
    for (const side of SIDES) {
      ribbon(trunk, [0.74, 0.85, 0.96, 1.07, 1.18, 1.29, 1.38].map((y) => [side * (leatherOpening(y) - 0.008), y]), 0.1, 0.05, { color: STEEL, light: 'metal', surface: 'zip', repeat: [1, 4.5] });
      ribbon(leatherJacket, [0.8, 0.9, 1, 1.1, 1.2].map((y) => [side * 0.41, y]), 0.004, 0.05, { color: ink, light: 'leather', surface: 'stitches', repeat: [1, 2.6] });
      ribbon(legs, [0.24, 0.32, 0.4, 0.48, 0.55].map((y) => [side * 0.24, y]), 0.006, 0.045, { color: jeans, surface: 'stitches', repeat: [1, 2] });
      for (const [x, y] of [[leatherOpening(1.3) + 0.12, 1.31], [0.34, 0.752], [0.47, 0.752]]) {
        const p = inFront(studded, side * x, y);
        body.ready(new SphereGeometry(0.022, 8, 4, 0, TURN, 0, 1.6).rotateX(PI / 2), { color: STEEL, light: 'metal', at: place(p, normalOf(studded, p, 0.02)), shade: lit });
      }
    }
    body.band(cord(0.43, 0.665, 0.02, 0.045), 8, { color: color('#241a1c'), light: 'leather' });
    body.ready(new TorusGeometry(0.075, 0.018, 5, 4).rotateZ(PI / 4).scale(1.15, 0.85, 1).toNonIndexed(), { color: GOLD, light: 'metal', at: place([0, 0.67, 0.455]), shade: lit });
    wearShoes(body, { main: '#c81f5f', sole: '#f3efe6', line: '#c81f5f', lace: '#f3efe6' });
  },
};

const hoodie: Shape = (p) => {
  const folds = 0.009 * sin(p[1] * 15 + 3 * noise(p[0] * 3, p[1] * 2, p[2] * 3)) * step(1.1, 0.75, p[1]) + 0.01 * noiseAt(p, 4);
  const body = keep(keep(trunk([p[0], max(p[1], 0.6), p[2]]) - 0.125 + folds, 0.64 - p[1], 0.04), p[1] - 1.4, 0.06);
  const hood = keep(ellipsoid(p, [0, 1.33, -0.48], [0.56, 0.25, 0.3]), -ellipsoid(p, [0, 1.5, -0.4], [0.36, 0.22, 0.2]), 0.06);
  const neck = hypot(hypot(p[0], p[2] + 0.03) - 0.6, (p[1] - 1.33 + 0.07 * step(-0.2, 0.6, p[2])) * 0.9) - 0.085;
  return join(join(body, hood, 0.08), neck, 0.05);
};
const urbano: Outfit = {
  shape: nearest((p) => keep(limb(p, [0, 1.2, 0], [0, 0.6, 0], 0.6, 0.46), 0.6 - p[1], 0.05), roundLegs),
  wear(body) {
    const blue = color('#3454e0');
    body.solid(hoodie, [-0.85, 0.5, -0.95], [0.85, 1.65, 0.85], 0.03, 2300, { color: blue, surface: 'jersey', depth: 1.5, uv: wrapped(0.55, 0.55) });
    body.band(cord(0.485, 0.635, 0.03, 0.065), 8, { color: color('#ffcf2b'), surface: 'jersey', repeat: [6, 0.6] });
    const pocket: Shape = (p) => {
      const [x, y] = [abs(p[0]), p[1]];
      return keep(keep(abs(trunk(p) - 0.14) - 0.022, max(x - 0.3 + 0.3 * max(0, y - 0.82), y - 0.98, 0.74 - y), 0.025), 0.1 - p[2], 0.02);
    };
    body.solid(pocket, [-0.4, 0.65, 0.1], [0.4, 1.05, 0.75], 0.016, 260, { color: scale(blue, 0.8), surface: 'jersey', depth: 1.5, uv: flatCut(1.8) });
    for (const side of SIDES) {
      const path = [1.3, 1.24, 1.17, side < 0 ? 1.03 : 1.1].map((y, i) => add(inFront(hoodie, side * (0.13 + 0.012 * i), y), [0, 0, 0.02]));
      body.strand(path, 0.017, { rings: 8, sides: 6, color: WHITE, shade: lit });
      body.ready(new CylinderGeometry(0.024, 0.024, 0.07, 8), { color: GOLD, light: 'metal', at: new Matrix4().setPosition(...path[3]), shade: lit });
    }
    wearLegs(body, legs, { color: color('#3a3d5c') });
    wearShoes(body, { main: '#f4f1ea', sole: '#ffffff', line: '#ffcf2b', lace: '#3454e0' });
  },
};

export const OUTFITS: Record<'gala' | 'balada' | 'pop' | 'disco' | 'tropical' | 'cabaret' | 'rockera' | 'urbano', Outfit> = { gala, balada, pop, disco, tropical, cabaret, rockera, urbano };
