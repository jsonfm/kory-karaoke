import { CylinderGeometry, TorusGeometry, Vector3 } from 'three';
import { ARM, BROW_HEIGHT, EYE } from '../../src/shared/band/materials';
import { printSleeve } from './clothes';
import { GOLD, type Hair } from './hair';
import { color, lit, MeshBuilder, place, star } from './mesh';
import { add, clamp, dot, join, keep, lightAt, limb, mix, noiseAt, profile, scale, step, TURN, unit, type Shape, type Vec } from './space';

const { min, max, abs, hypot, sin, cos, sqrt, PI } = Math;

const INK: Vec = [0.012, 0.008, 0.014];
const LASH = { color: INK, shade: lit };

export type Lids = { shadow: Vec; lashes: boolean; /** Of the outer corner, in radians. */ tilt: number; size: number };

/** The upper lid of an eye, open at the height of its center. The app turns it to close it. */
export function buildLid(side: number, skin: Vec, { shadow, lashes, tilt, size }: Lids) {
  const lid = new MeshBuilder();
  const radius = EYE.radius + 0.032;
  const at = place([0, 0, 0], [0, 0, 1], -side * tilt).scale(new Vector3(size, size, size));
  const outline = (v: number): [number, number] => {
    const x = v * 8;
    if (x < 6) return [radius, mix(0.02, 1.57, x / 6)];
    const edge = ((x - 6) / 2) * PI;
    return [radius - 0.02 + 0.02 * cos(edge), 1.57 + 0.065 * sin(edge)];
  };
  const shaded = (v: number) => 0.25 + 0.6 * step(0.3, 0.8, v);
  lid.sheet((u, v) => {
    const [away, down] = outline(clamp(v));
    return [sin(down) * sin(u * TURN) * away, cos(down) * away, sin(down) * cos(u * TURN) * away];
  }, 32, 14, {
    color: (_, __, v) => (v > 0.77 ? INK : v > 0.35 ? (skin.map((value, i) => mix(value, shadow[i], shaded(v))) as Vec) : skin),
    skin: (v) => (v > 0.77 ? 0 : v > 0.35 ? mix(1, 0.5, shaded(v)) : 1),
    shade: (p) => mix(0.75, 1, step(-0.02, 0.2, p[1])), at, flip: true,
  });
  lid.strand(
    [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map((angle): Vec => [sin(angle) * (radius + 0.002), -0.006, cos(angle) * (radius + 0.002)]),
    profile([0.006, 0.017, 0.019, 0.017, 0.006]), { ...LASH, rings: 14, sides: 6, out: () => [0, 1, 0], at },
  );
  if (lashes)
    for (let k = 0; k < 7; k++) {
      const angle = side * mix(-0.35, 1.25, k / 6);
      const length = mix(0.09, 0.19, k / 6);
      const direction: Vec = [sin(angle), 0, cos(angle)];
      const root = scale(direction, radius - 0.005);
      lid.strand(
        [root, add(add(root, direction, length * 0.45), [0, 0.1, 0], length), add(add(root, direction, length * 0.8), [0, 1, 0], length * 0.62)],
        profile([0.026, 0.016, 0.002]), { ...LASH, rings: 5, sides: 5, flat: 0.5, out: () => [0, 1, 0], at },
      );
    }
  return lid.finish();
}

export function buildBrow(side: number, hair: Hair, thin: boolean) {
  const brow = new MeshBuilder();
  const path = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const x = side * mix(0.12, 0.56, t);
    const y = BROW_HEIGHT + 0.07 * sin(t * 2.7) - 0.05 * t;
    return scale(unit([x, y, sqrt(1 - x * x - y * y)]), 1.035);
  });
  brow.strand(path, profile(thin ? [0.03, 0.046, 0.04, 0.022, 0.004] : [0.05, 0.066, 0.058, 0.035, 0.006]), {
    rings: 10, sides: 8, flat: 0.7, out: (p) => p, light: 'hair', surface: 'hair', depth: 0.5, color: scale(hair.dark, 0.8), shade: lit,
  });
  return brow.finish();
}

/** A plain ball that looks to the front. The app paints the mouth and the blush. */
export function buildSkull(skin: Vec, hair: Hair) {
  const skull = new MeshBuilder();
  const [columns, rows] = [56, 36];
  const points: Vec[] = [];
  const uvs: [number, number][] = [];
  const triangles: number[] = [];
  for (let row = 0; row <= rows; row++)
    for (let column = 0; column <= columns; column++) {
      const [away, angle] = [(row / rows) * PI, (column / columns) * TURN];
      points.push([sin(away) * cos(angle), sin(away) * sin(angle), cos(away)]);
      uvs.push([cos(angle) * away * 2.6, sin(angle) * away * 2.6]);
      if (row === rows || column === columns) continue;
      const first = row * (columns + 1) + column;
      const below = first + columns + 1;
      triangles.push(first, below, first + 1, first + 1, below, below + 1);
    }
  skull.put(points, points, uvs, triangles, {
    color: skin, skin: 1, surface: 'weave', depth: 0.34,
    shade(p) {
      const sockets = [-1, 1].map((side) => 0.2 * step(0.14, 0, hypot(p[0] - side * EYE.x, p[1] - EYE.y, p[2] - EYE.z) - EYE.radius));
      return clamp(hair.shade(p, p) - max(...sockets), 0.25, 1) * mix(0.6, 1, step(-0.98, -0.62, p[1]));
    },
  });
  return skull.finish();
}

/** An eye with its cornea. The app paints it. */
export function buildEye() {
  const eye = new MeshBuilder();
  eye.sheet((u, v) => {
    const [away, angle] = [v * 1.75, u * TURN];
    const radius = EYE.radius * (1 + 0.05 * step(0.62, 0.1, away));
    return [sin(away) * cos(angle) * radius, sin(away) * sin(angle) * radius, cos(away) * radius];
  }, 28, 16, { color: [1, 1, 1], light: 'gloss', flip: true });
  return eye.finish();
}

/** The gold ring between the head and the body. */
export function buildCollar() {
  const collar = new MeshBuilder();
  const outline = [[-0.075, 0.065], [-0.04, 0.075], [0.04, 0.075], [0.075, 0.04], [0.075, -0.04], [0.04, -0.075], [-0.075, -0.075]];
  const gold = { color: GOLD, light: 'metal', shade: (p: Vec) => mix(0.75, 1, step(1.48, 1.4, p[1])) } as const;
  collar.band((v) => {
    const x = clamp(v) * 6;
    const i = min(5, Math.floor(x));
    return [0.57 + mix(outline[i][0], outline[i + 1][0], x - i), 1.415 + mix(outline[i][1], outline[i + 1][1], x - i)];
  }, 6, gold);
  collar.band((v) => [0.6485, 1.445 - 0.06 * v], 8, { ...gold, surface: 'knurl', repeat: [9, 0.33] });
  return collar.finish();
}

/** The prize of a full power: two stars. In the head's space. */
export function buildGlasses() {
  const glasses = new MeshBuilder();
  const frame = { color: color('#fff0c4'), light: 'gloss' } as const;
  for (const side of [-1, 1]) {
    const at = place([side * 0.42, 0.2, 1], [side * 0.42, 0, 1], side * 0.12);
    glasses.ready(star(0.42, 0.05, 0.03), { ...frame, at });
    glasses.ready(star(0.3, 0.1, 0.02), { color: color('#1a1524'), light: 'gloss', at });
    glasses.strand([[side * 0.68, 0.24, 0.84], [side * 0.95, 0.24, 0.5], [side * 1.06, 0.22, 0]], 0.03, { ...frame, rings: 8, sides: 6 });
  }
  glasses.strand([[-0.2, 0.22, 1.05], [0, 0.25, 1.09], [0.2, 0.22, 1.05]], 0.03, { ...frame, rings: 4, sides: 6 });
  return glasses.finish();
}

export type Arms =
  | { kind: 'bare'; jewels: 'three bracelets' | 'two bracelets' | 'hoop' }
  | { kind: 'short'; cloth: string }
  | { kind: 'long'; cloth: string; cuff: string; thick?: boolean }
  | { kind: 'leather' };

const SHOULDER: Vec = [0, 0, 0];
const ELBOW: Vec = [0, ARM.upper, 0];
const WRIST: Vec = [0, ARM.upper + ARM.fore, 0];
/** Where a long sleeve ends. */
const SLEEVE_END = ARM.upper + ARM.fore * 0.74;
const UP: Vec = [0, 1, 0];
const ring = (height: number, direction: Vec = UP) => place([0, height, 0], direction);

/** An arm with its hand, straight up from the shoulder and with the palm to the front. */
export function buildArm(side: number, skin: Vec, arms: Arms) {
  const sleeved = arms.kind === 'long' || arms.kind === 'leather';
  const palm: Vec = [0, WRIST[1] + 0.13, 0];
  const fingers = [-0.37, 0.37].map((angle): Vec => [-side * sin(angle), cos(angle), 0]);
  const thumb = unit([side, 0.32, 0.25]);
  const hand: Shape = (p) => {
    let shape = hypot(p[0], p[1] - palm[1], p[2]) - 0.178;
    for (const finger of fingers) {
      const knuckle = add(palm, finger, 0.25);
      shape = join(shape, join(limb(p, add(palm, finger, 0.1), knuckle, 0.108, 0.1), limb(p, knuckle, add(add(palm, finger, 0.37), [0, 0, 0.035]), 0.1, 0.094), 0.02), 0.05);
    }
    shape = join(shape, limb(p, add(palm, UP, -0.02), add(palm, thumb, 0.29), 0.098, 0.09), 0.055);
    return join(shape, sleeved ? limb(p, ELBOW, WRIST, 0.11, 0.12) : join(limb(p, SHOULDER, ELBOW, 0.125, 0.11), limb(p, ELBOW, WRIST, 0.11, 0.095), 0.05), 0.06);
  };
  const longSleeve: Shape = (p) => {
    const [upper, fore] = [clamp(p[1] / ARM.upper), clamp((p[1] - ARM.upper) / (SLEEVE_END - ARM.upper))];
    const bent = Math.exp(-(((upper - 1) * 3.2) ** 2)) + Math.exp(-((fore * 3.4) ** 2)) * 0.8;
    const wrinkles = 0.008 * bent * sin((p[0] * side * 0.5 + p[1] * 1.2 + p[2] * 0.4) * 40 + 4 * noiseAt(p, 4)) + 0.012 * noiseAt(p, 6);
    const end = p[1] - SLEEVE_END;
    const sleeveTop: Vec = [0, SLEEVE_END, 0];
    let shape = keep(join(limb(p, SHOULDER, ELBOW, 0.195, 0.172), limb(p, ELBOW, sleeveTop, 0.168, 0.16), 0.09) + wrinkles, end - 0.03, 0.02);
    shape = join(shape, keep(abs(limb(p, ELBOW, WRIST, 0.168, 0.168) - 0.008) - 0.02, abs(end) - 0.04, 0.014), 0.012);
    return keep(shape, -(limb(p, ELBOW, WRIST, 0.135, 0.135) + max(0, -0.05 - end) * 3), 0.02);
  };
  const shortEnd = ARM.upper * 0.72;
  const shortSleeve: Shape = (p) => {
    const end = p[1] - shortEnd;
    return keep(keep(limb(p, SHOULDER, ELBOW, 0.2, 0.215) + 0.012 * noiseAt(p, 5), end, 0.02), -(limb(p, SHOULDER, ELBOW, 0.15, 0.165) + max(0, -0.07 - end) * 3), 0.02);
  };

  const sleeve = sleeved ? longSleeve : arms.kind === 'short' ? shortSleeve : null;
  const scene: Shape = sleeve ? (p) => min(hand(p), sleeve(p)) : hand;
  const mesh = new MeshBuilder(undefined, (p) => step(ARM.upper - 0.2, ARM.upper + 0.2, p[1]));
  /** The body takes light from the shoulder. */
  const shade = (p: Vec, normal: Vec) => lightAt(scene, p, normal) * mix(0.65, 1, step(-0.05, 0.3, p[1]));
  const [low, high]: Vec[] = [[-0.6, -0.3, -0.5], [0.6, 1.9, 0.5]];
  const flat = (): [number, number] => [0, 0];
  const rolled = (p: Vec): [number, number] => [Math.atan2(p[2], p[0]) * 0.36, p[1] * 2];
  mesh.solid(sleeved ? (p) => max(hand(p), SLEEVE_END - 0.06 - p[1]) : hand, low, high, 0.028, sleeved ? 620 : 900, { color: skin, skin: 1, uv: flat, shade });

  if (arms.kind === 'short') {
    mesh.solid(shortSleeve, low, high, 0.028, 420, { color: color(arms.cloth), surface: 'jersey', depth: 1.2, uv: (p) => [p[0] * 1.8, p[1] * 1.8], shade });
    printSleeve(mesh, shortSleeve, shortEnd, side);
  }
  if (arms.kind === 'long') {
    mesh.solid(longSleeve, low, high, 0.028, 1150, { color: color(arms.cloth), surface: 'jersey', depth: 1.5, uv: rolled, shade });
    if (arms.thick) mesh.ready(new CylinderGeometry(0.208, 0.208, 0.13, 30, 1).rotateX(PI / 2), { color: color(arms.cuff), at: ring(SLEEVE_END - 0.01), shade: lit });
    else mesh.ready(new TorusGeometry(0.142, 0.034, 8, 26).scale(1, 1, 1.5), { color: color(arms.cuff), at: ring(SLEEVE_END + 0.045), shade });
  }
  if (arms.kind === 'leather') {
    const ink = { color: color('#1a161e'), light: 'leather', surface: 'leather', shade } as const;
    mesh.solid(longSleeve, low, high, 0.028, 1150, { ...ink, uv: rolled });
    // One glove without fingers
    if (side < 0) {
      const glove: Shape = (p) => {
        const q = add(p, palm, -1);
        let shape = hand(p) - 0.024;
        for (const finger of fingers) shape = keep(shape, dot(q, finger) - 0.2, 0.02);
        return keep(keep(shape, dot(q, thumb) - 0.19, 0.02), -q[1] - 0.2, 0.02);
      };
      mesh.solid(glove, low, high, 0.025, 380, { ...ink, uv: (p) => [p[0] * 2, p[1] * 2] });
    }
  }
  if (arms.kind === 'bare') {
    if (arms.jewels === 'hoop') mesh.ready(new TorusGeometry(0.15, 0.045, 8, 26), { color: color('#ffd23e'), light: 'gloss', at: ring(WRIST[1] - 0.12), shade: lit });
    else {
      const thin = arms.jewels === 'three bracelets' ? 3 : 2;
      for (let i = 0; i < (side < 0 ? thin : 1); i++)
        mesh.ready(new TorusGeometry(0.142, side < 0 ? 0.017 : 0.034, 6, 24), {
          color: i === 1 ? color('#dfe2ea') : GOLD, light: 'metal', at: ring(WRIST[1] - 0.1 - i * 0.055, [0.12 * sin(i * 2), 1, 0.1 * cos(i * 3)]), shade: lit,
        });
    }
  }
  return mesh.finish();
}
