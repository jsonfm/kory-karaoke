/** Vectors and signed distances: negative inside a shape, positive outside, zero on its surface. */
export type Vec = [number, number, number];
export type Shape = (p: Vec) => number;

const { min, max, abs, hypot, sin, cos, floor } = Math;
export const TURN = 2 * Math.PI;

export const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
export const clamp = (value: number, low = 0, high = 1) => min(high, max(low, value));
export const step = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
/** Passes smoothly through values at equal distances, from 0 to 1. */
export const profile = (values: number[]) => (at: number) => {
  const x = at * (values.length - 1);
  const i = min(values.length - 2, floor(x));
  return mix(values[i], values[i + 1], step(0, 1, x - i));
};

export const add = (a: Vec, b: Vec, amount = 1): Vec => [a[0] + b[0] * amount, a[1] + b[1] * amount, a[2] + b[2] * amount];
export const sub = (a: Vec, b: Vec) => add(a, b, -1);
export const scale = (a: Vec, amount: number): Vec => [a[0] * amount, a[1] * amount, a[2] * amount];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec) => scale(a, 1 / (hypot(...a) || 1));
export const lerp = (a: Vec, b: Vec, amount: number): Vec => [mix(a[0], b[0], amount), mix(a[1], b[1], amount), mix(a[2], b[2], amount)];

/** Union with a soft seam. */
export const join = (a: number, b: number, soft: number) => {
  const h = max(soft - abs(a - b), 0) / soft;
  return min(a, b) - h * h * soft * 0.25;
};
/** Intersection with a soft edge. */
export const keep = (a: number, b: number, soft: number) => -join(-a, -b, soft);

/** How far `p` is between two points, from 0 to 1. */
export const along = (p: Vec, from: Vec, to: Vec) => {
  const way = sub(to, from);
  return clamp(dot(sub(p, from), way) / dot(way, way));
};
/** A stick with round ends of different radii. */
export const limb = (p: Vec, from: Vec, to: Vec, start: number, end: number) => {
  const t = along(p, from, to);
  return hypot(...sub(p, lerp(from, to, t))) - mix(start, end, t);
};
export const ellipsoid = (p: Vec, center: Vec, [rx, ry, rz]: Vec) => {
  const [x, y, z] = sub(p, center);
  const near = hypot(x / rx, y / ry, z / rz);
  return near < 0.001 ? -min(rx, ry, rz) : (near * (near - 1)) / hypot(x / rx ** 2, y / ry ** 2, z / rz ** 2);
};
export const roundBox = ([x, y, z]: Vec, [bx, by, bz]: Vec, radius: number) => {
  const [qx, qy, qz] = [abs(x) - bx + radius, abs(y) - by + radius, abs(z) - bz + radius];
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - radius;
};

export const random = (seed: number) => {
  const value = sin(seed * 127.1 + 3.7) * 43758.5;
  return value - floor(value);
};
const grain = (x: number, y: number, z: number) => {
  const value = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return value - floor(value);
};
/** From -1 to 1. */
export const noise = (x: number, y: number, z: number) => {
  const [i, j, k] = [floor(x), floor(y), floor(z)];
  const [u, v, w] = [step(0, 1, x - i), step(0, 1, y - j), step(0, 1, z - k)];
  const layer = (c: number) => mix(mix(grain(i, j, c), grain(i + 1, j, c), u), mix(grain(i, j + 1, c), grain(i + 1, j + 1, c), u), v);
  return mix(layer(k), layer(k + 1), w) * 2 - 1;
};
export const noiseAt = (p: Vec, size: number) => noise(p[0] * size, p[1] * size, p[2] * size);

export const normalOf = (shape: Shape, [x, y, z]: Vec, e = 0.003): Vec =>
  unit([
    shape([x + e, y, z]) - shape([x - e, y, z]),
    shape([x, y + e, z]) - shape([x, y - e, z]),
    shape([x, y, z + e]) - shape([x, y, z - e]),
  ]);
/** Share of the light around that reaches a point of a surface, from 0 to 1. */
export const lightAt = (scene: Shape, p: Vec, normal: Vec) => {
  let dark = 0;
  let weight = 1;
  for (const distance of [0.03, 0.07, 0.14, 0.26, 0.44]) {
    dark += (max(0, distance - scene(add(p, normal, distance))) / distance) * weight;
    weight *= 0.72;
  }
  return clamp(1 - dark * 0.42, 0.12, 1);
};
/** Moves towards the surface in steps of `direction` until it touches it. */
export const reach = (shape: Shape, from: Vec, direction: Vec): Vec => {
  let p = from;
  for (let i = 0; i < 90; i++) {
    const distance = shape(p);
    if (distance < 0.0005) break;
    p = add(p, direction, distance * 0.65);
  }
  return p;
};
export const wrap = (value: number, size: number) => ((value % size) + size) % size;
export const around = ([x, , z]: Vec) => Math.atan2(x, z);
export const onCircle = (angle: number, radius: number, y: number): Vec => [sin(angle) * radius, y, cos(angle) * radius];
