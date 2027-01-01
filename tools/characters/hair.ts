import { CatmullRomCurve3, IcosahedronGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { color, lit, MeshBuilder, place, star, turned } from './mesh';
import { add, clamp, cross, ellipsoid, join, keep, lerp, mix, noiseAt, profile, scale, step, sub, TURN, unit, type Shape, type Vec } from './space';

const { min, max, abs, hypot, sin, cos, sqrt, PI } = Math;

export const GOLD = color('#ffc14d');
const SIDES = [-1, 1];

/** In the head's own space: its center is the origin and its radius is 1. */
export const head: Shape = (p) => hypot(...p) - 1;

type LockStyle = { flat?: number; /** How light its tip gets. */ lift?: number; rings?: number; sides?: number };
/** A ball inside the hair, to know what it covers. */
type Ball = { center: Vec; radius: number };

/** A point on a ball of this radius, from an angle around the head and a height. */
const onHead = (angle: number, y: number, radius = 1): Vec => {
  const across = sqrt(1 - y * y);
  return [sin(angle) * across * radius, y * radius, cos(angle) * across * radius];
};
/** From `a` to `b` through the direction `via`. */
const bend = (a: Vec, via: Vec, b: Vec, t: number, pull = 2) => unit(add(add(scale(a, (1 - t) ** 2), via, pull * t * (1 - t)), b, t * t));

/** Hair as a few big locks, each one with its direction. */
export class Hair {
  readonly mesh = new MeshBuilder();
  private readonly balls: Ball[] = [];
  /** Hair that is not made of locks. It gives shade too. */
  puff: Ball | null = null;
  private readonly locks: { path: Vec[]; width: (along: number) => number; style: LockStyle }[] = [];
  readonly dark: Vec;
  readonly bright: Vec;

  constructor([dark, bright]: [string, string], private readonly glossy: boolean) {
    this.dark = color(dark);
    this.bright = color(bright);
  }

  lock(path: Vec[], widths: number[], style: LockStyle = {}) {
    const width = profile(widths);
    this.locks.push({ path, width, style });
    const curve = new CatmullRomCurve3(path.map((p) => new Vector3(...p)));
    for (let i = 0; i <= 10; i++) this.balls.push({ center: curve.getPoint(i / 10).toArray() as Vec, radius: width(i / 10) * (style.flat ?? 0.62) * 0.8 });
  }

  /** From `a` to `b` over the head, `height` away from it, with a loose tip. */
  fall(a: Vec, b: Vec, height: number, curve: number, widths: number[], flick = 0.05, style: LockStyle = {}) {
    const [from, to] = [unit(a), unit(b)];
    const side = unit(cross(from, to));
    const path = [0, 0.22, 0.45, 0.68, 0.88].map((t) => scale(unit(add(lerp(from, to, t), side, curve * sin(PI * t))), 1.03 + height * sin(PI * (0.12 + 0.8 * t))));
    const end = scale(to, 1.05 + flick);
    path.push(add(end, unit(sub(end, path[4])), 0.03));
    this.lock(path, widths, { flat: 0.5, ...style });
  }

  /** From `a` to `b` close to the head. It is born under the skin, so the hairline shows no roots. */
  comb(a: Vec, via: Vec, b: Vec, radii: number[], width: number, style: LockStyle = {}) {
    const [from, to] = [unit(a), unit(b)];
    this.lock(
      [0, 0.1, 0.28, 0.5, 0.74, 0.9, 1].map((t, i) => scale(bend(from, via, to, t), radii[i])),
      [0.7, 1.05, 1.15, 1.15, 1, 0.8, 0.5].map((value) => value * width),
      { flat: 0.55, rings: 18, sides: 10, ...style },
    );
  }

  /** Locks that wind around an axis. */
  knot(center: Vec, axis: Vec, radius: number) {
    const x = unit(cross(axis, [0, 0, 1]));
    const y = cross(axis, x);
    for (let k = 0; k < 5; k++)
      this.lock(
        [0, 1, 2, 3, 4, 5].map((i) => {
          const angle = (k * TURN) / 5 + i * 0.62;
          const away = radius * 0.82 * sin(0.5 + i * 0.46);
          return add(add(add(center, x, sin(angle) * away), y, cos(angle) * away), axis, radius * (-0.62 + i * 0.29));
        }),
        [0.35, 0.56, 0.6, 0.54, 0.38, 0.06].map((value) => value * radius),
        { flat: 0.75, lift: 0.45 + 0.35 * (k % 2), rings: 16, sides: 10 },
      );
  }

  /** Flat strands down to the sideburn. */
  sideburn(side: number) {
    for (let k = 0; k < 4; k++)
      this.lock(
        ([[0.8, 0.44], [0.64, 0.415], [0.48, 0.38], [0.31, 0.35], [0.15 - 0.05 * k, 0.31]] as const).map(([y, front]) => {
          const z = front - 0.1 * k + 0.02;
          return scale(unit([side * sqrt(max(0.03, 1 - y * y - z * z)), y, z]), 1.015 + 0.008 * k);
        }),
        [0.05, 0.085, 0.09, 0.075, 0.012],
        { flat: 0.34, lift: 0.3 + 0.12 * (k % 2), rings: 16, sides: 8 },
      );
  }

  /** Share of the light that the hair lets through to a point of the head. */
  readonly shade = (p: Vec, normal: Vec) => {
    let dark = 0;
    let weight = 1;
    for (const distance of [0.05, 0.12, 0.24]) {
      const q = add(p, normal, distance);
      let nearest = head(q);
      for (const { center, radius } of this.puff ? [...this.balls, this.puff] : this.balls) nearest = min(nearest, hypot(q[0] - center[0], q[1] - center[1], q[2] - center[2]) - radius);
      dark += clamp((distance - nearest) / distance) * weight;
      weight *= 0.7;
    }
    return clamp(1.08 - dark * 0.4, 0.3, 1);
  };
  readonly hides = (p: Vec) => head(p) < -0.02 || this.balls.some(({ center, radius }) => hypot(...sub(p, center)) < radius - 0.01);

  private tone(amount: number) {
    return lerp(this.dark, this.bright, amount);
  }

  /** Paints the locks. `upright` is how much they stand on the head instead of hanging. */
  weave(upright = 0.8) {
    for (const { path, width, style } of this.locks)
      this.mesh.strand(path, width, {
        rings: style.rings ?? 24, sides: style.sides ?? 14, flat: style.flat ?? 0.62, out: (p) => unit([p[0], p[1] * upright, p[2]]),
        light: this.glossy ? 'hair' : 'skin', surface: 'hair', depth: this.glossy ? 0.42 : 0.6,
        color: (_, __, v) => this.tone(step(0.25, 1, v) * (style.lift ?? 0.75)), shade: this.shade,
      });
  }

  /** A thin layer over the skull, so no skin shows between the locks. */
  scalp(shape: Shape, cell: number, target: number, tone: number, darkest: number) {
    this.mesh.solid((p) => keep(shape(p), 0.93 - hypot(...p), 0.02), [-1.15, -1.1, -1.15], [1.15, 1.15, 1.1], cell, target, {
      light: 'hair', surface: 'hair', depth: 0.6, uv: (p) => [Math.atan2(p[0], p[2]) * 1.6, p[1] * 0.6],
      color: this.tone(tone), shade: (p, normal) => (darkest ? max(darkest, this.shade(p, unit(p))) : this.shade(p, normal)),
    });
  }
}

/** Where the hair ends: below zero there is hair. */
const sweptLine: Shape = (p) => 0.87 - 0.62 * step(0.5, 0.12, p[2]) - 0.42 * step(0.05, -0.65, p[2]) - p[1];
const shortLine: Shape = (p) => 0.8 - 0.62 * step(0.5, 0.25, p[2]) - 0.36 * step(0, -0.6, p[2]) - p[1];
const scalpUnder = (line: Shape): Shape => (p) => keep(hypot(...p) - 1.03, line(p), 0.018);

type Hairdo = { glossy: boolean; upright?: number; build(hair: Hair): void };

/** Combed back and a little to one side, highest just behind the hairline. */
const gala: Hairdo = {
  glossy: false,
  build(hair) {
    const back = (angle: number, width: number, high: number, lift: number, drop = 0) => {
      const center = cos(angle * 1.15);
      const from = onHead(angle, mix(0.56, 0.87, center));
      const radii = [0.9, 1.08, high, high * 0.99, mix(high, 1.06, 0.5), 1.07, 1.03];
      const to = unit([sin(angle) * 0.62 - 0.16, 0.3 - drop, -0.85]);
      hair.lock(
        [0, 0.1, 0.26, 0.46, 0.68, 0.87, 1].map((t, i) => {
          const way = bend([from[0] * 1.15, from[1], from[2]], [sin(angle) * 0.62 - 0.2, 1, 0.22], to, t, 1.5);
          const radius = i > 1 && i < 5 ? mix(1.07, radii[i], 0.35 + 0.65 * center) : radii[i];
          return add(scale(way, radius), [-1, 0, 0.2], 0.05 * sin(t * 4 + angle * 2));
        }),
        [0.8, 1.15, 1.25, 1.2, 1.05, 0.8, 0.05].map((value) => value * width),
        { flat: 0.58, lift, rings: 24, sides: 10 },
      );
    };
    for (const [angle, width, high, lift] of [
      [-0.98, 0.17, 1.19, 0.4], [-0.74, 0.2, 1.24, 0.6], [-0.46, 0.15, 1.27, 0.35], [-0.24, 0.21, 1.3, 0.7], [0.04, 0.16, 1.28, 0.4],
      [0.27, 0.2, 1.24, 0.62], [0.52, 0.14, 1.18, 0.35], [0.74, 0.19, 1.19, 0.6], [0.96, 0.17, 1.17, 0.4],
    ]) back(angle, width, high, lift);
    [[-0.6, 0.07, 1.3, 0.95], [-0.33, 0.06, 1.38, 1], [-0.08, 0.075, 1.37, 0.9], [0.16, 0.055, 1.34, 1], [0.42, 0.065, 1.27, 0.9]]
      .forEach(([angle, width, high, lift], i) => back(angle, width, high, lift, 0.1 * (i % 2)));
    for (let k = 0; k < 9; k++) {
      const angle = mix(1.75, 4.53, k / 8);
      hair.fall([-0.12, 0.75, -0.66], [sin(angle) * 0.96, -0.04 - 0.3 * sin((k / 8) * PI) - 0.03 * (k % 2), cos(angle) * 0.96], 0.03, 0, [0.1, 0.18, 0.2, 0.17, 0.11, 0.01], -0.02, { lift: 0.4 + 0.25 * (k % 2), rings: 14, sides: 8 });
    }
    for (const side of SIDES) {
      hair.sideburn(side);
      // The sides are combed back like the top, fuller near it and close to the head above the cheek
      for (const [y, z, width, radius, lift] of [[0.7, 0.4, 0.2, 1.13, 0.55], [0.54, 0.385, 0.19, 1.11, 0.35], [0.39, 0.365, 0.17, 1.07, 0.6], [0.26, 0.34, 0.13, 1.035, 0.4]]) {
        const from = unit([side * sqrt(1 - y * y - z * z), y, z]);
        const to = unit([side * 0.5, y * 0.55 - 0.28, -0.85]);
        hair.lock(
          [0, 0.1, 0.28, 0.5, 0.74, 0.9, 1].map((t, i) => scale(bend(from, [side * 1.05, y * 0.95 - 0.02, -0.12], to, t), [0.91, mix(1.05, radius, 0.45), radius, radius, mix(radius, 1.06, 0.4), 1.07, 1.03][i])),
          [0.7, 1.05, 1.15, 1.15, 1, 0.7, 0.05].map((value) => value * width),
          { flat: 0.46, lift, rings: 20, sides: 10 },
        );
      }
    }
    const line: Shape = (p) => 0.84 - 0.95 * step(0.5, 0.22, p[2]) - 0.34 * step(0, -0.6, p[2]) - p[1];
    const side: Shape = (p) => max(p[2] - 0.12, 0.2 - p[1], p[1] - 0.7);
    const layer: Shape = (p) => hypot(...p) - 1.026;
    hair.scalp((p) => join(keep(layer(p), line(p), 0.018), keep(layer(p), side(p), 0.05), 0.08), 0.028, 1100, 0.25, 0.72);
  },
};

/** Long waves with the parting at one side, and a pin of stars. */
const balada: Hairdo = {
  glossy: true,
  upright: 0.3,
  build(hair) {
    for (let k = 0; k < 3; k++) {
      const [z, j] = [-0.34 * k, 0.04 * sin(k * 2.3)];
      for (const side of SIDES)
        hair.lock(
          [
            [0.28, 0.96, 0.22 + z], [0.28 + side * 0.42, 1.06 + j - (side > 0 ? 0.04 : 0), 0.36 + z], [side * 0.86, 0.74, 0.36 + z], [side * 1.06, 0.24 + j, 0.26 + z],
            [side * 1.02, -0.28, 0.22 + z], [side * 1.05, -0.72 + j, 0.2 + z], [side * 1.24, -1.04 + j, 0.2 + z], [side * 1.52, -1.08 + j, 0.22 + z], [side * 1.62, -0.9 + j, 0.24 + z],
          ],
          [0.1, 0.25, 0.28, 0.28, 0.28, 0.29, 0.24, 0.13, 0.02],
          { flat: 0.8 },
        );
    }
    hair.lock([[0.34, 0.97, 0.34], [-0.02, 1, 0.68], [-0.44, 0.84, 0.74], [-0.8, 0.46, 0.64], [-0.98, 0, 0.5], [-1.06, -0.4, 0.42]], [0.08, 0.18, 0.22, 0.2, 0.14, 0.02], { flat: 0.6, lift: 0.3 });
    hair.lock([[0.26, 0.97, 0.34], [0.56, 0.92, 0.62], [0.84, 0.6, 0.62], [1, 0.16, 0.5], [1.07, -0.3, 0.42]], [0.07, 0.16, 0.18, 0.14, 0.02], { flat: 0.6, lift: 0.3 });
    for (let i = -1; i <= 1; i++) hair.lock([[i * 0.1, 0.95, -0.4], [i * 0.5, 0.6, -0.95], [i * 0.6, -0.2, -1], [i * 0.64, -0.8, -0.85], [i * 0.8, -1.1, -0.95]], [0.12, 0.4, 0.42, 0.36, 0.04]);
    hair.scalp((p) => keep(hypot(...p) - 1.05, 0.94 - 1.9 * step(0.4, -0.05, p[2]) - p[1], 0.05), 0.045, 520, 0, 0);
    for (const [x, y, z, radius] of [[0.5, 0.98, 0.58, 0.17], [0.71, 0.88, 0.6, 0.11], [0.86, 0.75, 0.59, 0.075]]) {
      const [at, direction]: Vec[] = [[x, y + 0.1, z + 0.09], [x, y * 0.8, z * 1.5]];
      hair.mesh.ready(star(radius, 0.03, 0.022), { color: GOLD, light: 'metal', at: place(at, direction), shade: lit });
      hair.mesh.ready(new IcosahedronGeometry(radius * 0.36, 1), { color: color('#7fdcff'), light: 'gloss', at: place(add(at, unit(direction), 0.035), direction), shade: lit });
    }
  },
};

/** Two buns with their ribbons, and a fringe to one side. */
const pop: Hairdo = {
  glossy: true,
  build(hair) {
    for (const side of SIDES) {
      const axis = unit([side * 0.74, 0.78, -0.02]);
      [[0.02, 0.9, 0.44], [0.32, 0.84, 0.46], [0.6, 0.68, 0.42], [0.77, 0.5, 0.38], [0.86, 0.36, 0.32]].forEach(([x, y, z], k) =>
        hair.comb([side * x, y, z], [side * 0.55, 0.75, 0.2 - 0.05 * k], axis, [0.92, 1.05, 1.1, 1.12, 1.12, 1.12, 1.1], 0.17, { lift: 0.4 + 0.35 * (k % 2) }));
      for (let k = 0; k < 6; k++) {
        const angle = 1.75 + k * 0.27;
        hair.comb([side * sin(angle) * 0.97, 0.16 - 0.07 * k, cos(angle) * 0.97], [side * 0.7, 0.35, -0.55], axis, [0.94, 1.04, 1.1, 1.13, 1.13, 1.12, 1.1], 0.24, { lift: 0.4 + 0.35 * (k % 2) });
      }
      hair.knot(scale(axis, 1.3), axis, 0.42);
      hair.lock([[side * 0.8, 0.56, 0.4], [side * 0.97, 0.42, 0.5], [side * 1.04, 0.1, 0.48], [side * 0.98, -0.2, 0.44], [side * 1.1, -0.42, 0.5]], [0.03, 0.08, 0.08, 0.05, 0.004], { lift: 0.95, rings: 16, sides: 8 });
      hair.mesh.ready(new TorusGeometry(0.27, 0.06, 8, 26), { color: color('#ffd23e'), light: 'gloss', at: place(scale(axis, 1.1), axis), shade: () => 0.95 });
    }
    [[-0.58, 0.44, 0.12], [-0.43, 0.56, 0.15], [-0.24, 0.63, 0.16], [-0.03, 0.68, 0.15], [0.2, 0.74, 0.12]].forEach(([x, y, width], k) =>
      hair.fall([0.3, 1, 0.22 - 0.03 * k], [x, y, sqrt(1 - x * x - y * y)], 0.1, -0.06, [0.4, 1, 1.1, 0.95, 0.6, 0.05].map((value) => value * width), 0.05, { flat: 0.5, lift: 0.5 + 0.4 * (k % 2), rings: 16, sides: 10 }));
    hair.scalp(scalpUnder(sweptLine), 0.028, 1000, 0.25, 0.7);
  },
};

/** An afro with its curls drawn, and a mustache. */
const disco: Hairdo = {
  glossy: false,
  build(hair) {
    hair.puff = { center: [0, 0.46, -0.2], radius: 1.22 };
    const puff: Shape = (p) => {
      let d = ellipsoid(p, [0, 0.44, -0.14], [1.32, 1.17, 1.2]) - 0.05 * noiseAt(p, 4.2) - 0.035 * noiseAt([p[0] + 7 / 9, p[1], p[2]], 9);
      d = keep(d, -ellipsoid(p, [0, -0.28, 1.12], [0.9, 1.13, 1.16]), 0.14);
      return keep(keep(d, -0.36 - p[1], 0.3), 0.93 - hypot(...p), 0.03);
    };
    hair.mesh.solid(puff, [-1.5, -0.6, -1.5], [1.5, 1.8, 1.3], 0.04, 3800, {
      surface: 'curls',
      uv(p) {
        const q = sub(p, [0, 0.2, -0.1]);
        const away = hypot(q[0], q[2]) || 1;
        const angle = Math.atan2(away, q[1]) * 0.62;
        return [(q[0] / away) * angle, (q[2] / away) * angle];
      },
      color: (p) => lerp(hair.dark, hair.bright, 0.35 + 0.5 * step(-0.2, 1.5, p[1])),
      shade: (p) => mix(0.45, 1, step(0.98, 1.25, hypot(...p))),
    });
    for (const side of SIDES)
      hair.mesh.strand(
        [[0.03, -0.235, 1], [0.03 + side * 0.12, -0.225, 1], [0.03 + side * 0.25, -0.27, 0.965], [0.03 + side * 0.36, -0.3, 0.915], [0.03 + side * 0.43, -0.25, 0.9]],
        profile([0.03, 0.062, 0.058, 0.034, 0.005]),
        { rings: 14, sides: 10, flat: 0.7, out: (p) => p, light: 'hair', surface: 'hair', depth: 0.6, color: scale(hair.dark, 1.04), shade: lit },
      );
  },
};

/** A straw hat over short hair. */
const tropical: Hairdo = {
  glossy: false,
  build(hair) {
    for (let k = 0; k < 15; k++) {
      const angle = mix(1.2, TURN - 1.2, k / 14);
      const low = 0.02 - 0.26 * sin((k / 14) * PI);
      const j = 0.07 * sin(k * 2.7);
      const at = (y: number, radius: number, turn = 0) => onHead(angle + turn, y, radius);
      hair.lock([at(0.64, 0.9), at(0.5, 0.99), at(0.34, 1.05), at(0.18, 1.09, 0.03), at(low + 0.06 + j, 1.08, 0.06), at(low - 0.1 + j, 1.13, 0.1)], [0.1, 0.15, 0.16, 0.16, 0.11, 0.006], { flat: 0.5, lift: 0.45 + 0.5 * (k % 2), rings: 12, sides: 8 });
    }
    hair.scalp(scalpUnder((p) => max(shortLine(p), p[1] - 0.6)), 0.028, 1000, 0.25, 0.7);

    const at = turned([0, 0.6, -0.06], [-0.13, 0, 0.07]);
    const [straw, edge] = [color('#f2cf86'), color('#d9a95a')];
    const hat = (outline: [number, number][], columns: number, rows: number, paint: Omit<Parameters<MeshBuilder['sheet']>[3], 'at' | 'flip'>) =>
      hair.mesh.sheet((u, v) => {
        const angle = (u - 0.5) * TURN;
        const x = clamp(v) * (outline.length - 1);
        const i = min(outline.length - 2, Math.floor(x));
        const radius = mix(outline[i][0], outline[i + 1][0], x - i);
        const y = mix(outline[i][1], outline[i + 1][1], x - i);
        return [sin(angle) * radius, y + step(0.9, 1.6, radius) * (0.07 * cos(2 * angle) - 0.02 + 0.02 * sin(3 * angle)), cos(angle) * radius];
      }, columns, rows, { at, flip: true, ...paint });
    hat([[0.001, 0.68], [0.2, 0.7], [0.42, 0.69], [0.6, 0.62], [0.7, 0.48], [0.76, 0.28], [0.82, 0.05]], 40, 12, { color: straw, surface: 'weave', depth: 1.5, repeat: [9, 2], shade: lit });
    hat([[0.8, 0.07], [1, 0.035], [1.3, 0], [1.58, 0], [1.62, -0.02], [1.58, -0.045], [1.3, -0.045], [1, -0.01], [0.8, 0.02]], 56, 16, {
      color: (_, __, v) => (v > 1.9 ? edge : straw), surface: 'weave', depth: 1.5, repeat: [14, 3.6], shade: (_, __, v) => (v > 1.9 ? 0.5 : 1),
    });
    hat([[0.79, 0.24], [0.835, 0.22], [0.85, 0.1], [0.84, 0.05]], 40, 3, { color: color('#e8452f'), surface: 'jersey', repeat: [8, 0.5], shade: lit });
  },
};

/** A blunt bob with a fringe, and a star at one side. */
const cabaret: Hairdo = {
  glossy: true,
  build(hair) {
    for (let k = 0; k < 9; k++) {
      const angle = mix(-0.78, 0.78, k / 8);
      hair.fall([0, 1, 0.1], [sin(angle) * 0.8, 0.62 - 0.1 * (angle / 0.78) ** 2, cos(angle) * 0.8], 0.13, 0, [0.065, 0.13, 0.15, 0.15, 0.143, 0.0455], 0.07, { flat: 0.5, lift: 0.3 + 0.4 * (k % 2), rings: 16, sides: 10 });
    }
    for (let k = 0; k < 15; k++) {
      const angle = mix(0.92, TURN - 0.92, k / 14);
      const [x, z] = [sin(angle), cos(angle)];
      hair.lock(
        [[0, 1, 1.03], [0.5, 0.9, 1.15], [0.95, 0.5, 1.22], [1, 0.05, 1.24], [1, -0.34, 1.25], [0.9, -0.62, 1.19]].map(([out, y, radius]) => scale(unit([x * out, y + 0.03 * sin(k * 2.1), z * out * (1 - 0.1 * abs(x)) - 0.05]), radius)),
        [0.08, 0.24, 0.27, 0.27, 0.25, 0.07],
        { flat: 0.5, lift: 0.3 + 0.4 * (k % 2), rings: 20, sides: 10 },
      );
    }
    hair.scalp(scalpUnder((p) => 0.78 - 1.25 * step(0.42, 0, p[2]) - p[1]), 0.028, 1000, 0.25, 0.7);
    const direction = unit([0.74, 0.5, 0.62]);
    hair.mesh.ready(star(0.2, 0.035, 0.025), { color: GOLD, light: 'metal', at: place(scale(direction, 1.31), direction, 0.2), shade: lit });
    hair.mesh.ready(new IcosahedronGeometry(0.07, 1), { color: color('#3df0c0'), light: 'gloss', at: place(scale(direction, 1.345), direction), shade: lit });
  },
};

/** A high ponytail, with the fringe across the forehead. */
const rockera: Hairdo = {
  glossy: true,
  build(hair) {
    const axis = unit([0.42, 1, -0.3]);
    [[-0.86, 0.36, 0.32], [-0.77, 0.52, 0.4], [-0.56, 0.72, 0.46], [-0.3, 0.85, 0.45], [0, 0.9, 0.44], [0.3, 0.86, 0.45], [0.58, 0.7, 0.44], [0.77, 0.5, 0.39], [0.86, 0.36, 0.32]].forEach(([x, y, z], k) =>
      hair.comb([x, y, z], [x * 0.55, 0.95, 0.1], axis, [0.92, 1.05, 1.1, 1.13, 1.13, 1.13, 1.12], 0.19, { lift: 0.4 + 0.4 * (k % 2) }));
    for (let k = 0; k < 8; k++) {
      const angle = mix(1.75, 4.53, k / 7);
      hair.comb([sin(angle) * 0.97, 0.1 - 0.3 * sin((k / 7) * PI), cos(angle) * 0.97], [sin(angle) * 0.5, 0.5, -0.6], axis, [0.94, 1.04, 1.1, 1.13, 1.13, 1.13, 1.12], 0.26, { lift: 0.4 + 0.4 * (k % 2) });
    }
    const root = scale(axis, 1.2);
    [[0, 0, 1], [0.16, 0.1, 0.9], [-0.14, 0.12, 1.08], [0.05, -0.16, 0.95], [0.02, 0.22, 0.85], [-0.1, -0.1, 0.8]].forEach(([x, z, long], k) =>
      hair.lock(
        [
          root, add(root, [0.1 + x * 0.4, 0.3, z * 0.5]), add(root, [0.42 + x, 0.46 * long, z]), add(root, [0.8 + x, 0.22 * long, z + 0.05]),
          add(root, [1 + x * 0.8, -0.28 * long, z + 0.12]), add(root, [0.98 + x * 0.8, -0.8 * long, z + 0.16]), add(root, [1.2 + x * 0.6, -1.16 * long, z + 0.2]),
        ],
        [0.13, 0.2, 0.26, 0.27, 0.24, 0.16, 0.006],
        { flat: 0.72, lift: 0.6 + 0.4 * (k % 2), rings: 24, sides: 12 },
      ));
    [[0.34, 0.96, 0.3, 0], [0.26, 0.98, 0.42, 0.1], [0.2, 0.95, 0.5, 0.19]].forEach(([x, y, z, drop], k) =>
      hair.lock(
        [
          [x + 0.06, y * 0.9, z - 0.1], [x - 0.1, 1.1 - drop * 0.5, z + 0.2], [-0.24, 0.96 - drop, 0.74 + drop * 0.6], [-0.58, 0.7 - drop, 0.66 + drop * 0.6],
          [-0.86, 0.4 - drop, 0.5 + drop * 0.4], [-1, 0.14 - drop, 0.44 + drop * 0.3], [-1.12, 0.02 - drop, 0.5],
        ],
        [0.02, 0.13, 0.17, 0.16, 0.12, 0.07, 0.004],
        { flat: 0.55, lift: 0.6 + 0.2 * k, rings: 22, sides: 10 },
      ));
    hair.scalp(scalpUnder(sweptLine), 0.028, 1000, 0.25, 0.7);
    hair.mesh.ready(new TorusGeometry(0.17, 0.065, 8, 24), { color: color('#1a161e'), light: 'leather', at: place(scale(axis, 1.24), axis), shade: lit });
  },
};

/** A cap to one side over short hair. */
const urbano: Hairdo = {
  glossy: false,
  build(hair) {
    for (const side of SIDES) hair.sideburn(side);
    for (let k = 0; k < 9; k++) {
      const angle = mix(1.6, 4.68, k / 8);
      hair.fall([0, 0.7, -0.4], [sin(angle) * 0.97, -0.02 - 0.2 * sin((k / 8) * PI), cos(angle) * 0.97], 0.03, 0, [0.1, 0.18, 0.19, 0.15, 0.1, 0.01], -0.02, { lift: 0.4 + 0.2 * (k % 2), rings: 12, sides: 8 });
    }
    hair.scalp(scalpUnder(shortLine), 0.028, 1000, 0.25, 0.7);

    const at = turned([0, 0, 0], [-0.15, 0.34, 0.05]);
    const [blue, yellow] = [color('#2b49d8'), color('#ffcf2b')];
    const dome: Shape = (p) => keep(keep(ellipsoid(p, [0, 0.44, -0.04], [1.09, 0.82, 1.1]), 0.58 - p[1], 0.03), 0.99 - hypot(...p), 0.02);
    const visor: Shape = (p) => {
      const y = 0.635 - 0.2 * p[0] * p[0] - 0.16 * max(0, p[2] - 0.9);
      return keep(keep(abs(p[1] - y) - 0.024, ellipsoid([p[0], 0, p[2]], [0, 0, 0.86], [0.8, 1, 0.86]), 0.02), 0.8 - p[2], 0.02) * 0.8;
    };
    hair.mesh.solid(dome, [-1.2, 0.4, -1.2], [1.2, 1.35, 1.2], 0.035, 900, {
      at, color: blue, surface: 'jersey', depth: 1.3, shade: lit,
      uv(p) {
        const away = hypot(p[0], p[2]) || 1;
        const angle = Math.atan2(away, p[1] - 0.2) * 1.6;
        return [(p[0] / away) * angle, (p[2] / away) * angle];
      },
    });
    hair.mesh.solid(visor, [-0.9, 0.1, 0.7], [0.9, 0.75, 1.85], 0.022, 420, { at, color: blue, surface: 'jersey', uv: (p) => [p[0] * 1.5, p[2] * 1.5], shade: (_, normal) => (normal[1] < -0.2 ? 0.45 : 1) });
    hair.mesh.ready(star(0.2, 0.04, 0.03), { color: yellow, light: 'gloss', at: at.clone().multiply(place([0, 0.9, 0.98], [0, 0.44, 1])), shade: lit });
    hair.mesh.ready(new SphereGeometry(0.07, 14, 6, 0, TURN, 0, 1.6), { color: yellow, light: 'gloss', at: at.clone().multiply(place([0, 1.255, -0.04])), shade: lit });
  },
};

export const HAIRDOS = { gala, balada, pop, disco, tropical, cabaret, rockera, urbano };

