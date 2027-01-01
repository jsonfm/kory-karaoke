/** Signed distances: negative inside a shape, positive outside, zero on its surface. */
export type Vec = [number, number, number];
export type Shape = (x: number, y: number, z: number) => number;

const { min, max, abs, sqrt, hypot, sin, cos, sign } = Math;

export const step = (from: number, to: number, value: number) => {
  const t = min(1, max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** Union with a soft seam. */
export const join = (a: number, b: number, soft: number) => {
  const h = max(soft - abs(a - b), 0) / soft;
  return min(a, b) - h * h * soft * 0.25;
};
/** Intersection with a soft edge. */
export const keep = (a: number, b: number, soft: number) => -join(-a, -b, soft);

export const ball = (x: number, y: number, z: number, [cx, cy, cz]: Vec, radius: number) => hypot(x - cx, y - cy, z - cz) - radius;

export function ellipsoid(x: number, y: number, z: number, [cx, cy, cz]: Vec, [rx, ry, rz]: Vec) {
  const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz];
  const near = hypot(a, b, c);
  return near < 0.001 ? -min(rx, ry, rz) : (near * (near - 1)) / hypot(a / rx, b / ry, c / rz);
}

/** A capsule whose ends have different radii. */
export function limb(x: number, y: number, z: number, from: Vec, to: Vec, r1: number, r2: number) {
  const [bx, by, bz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const [px, py, pz] = [x - from[0], y - from[1], z - from[2]];
  const l2 = bx * bx + by * by + bz * bz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const along = px * bx + py * by + pz * bz;
  const past = along - l2;
  const [qx, qy, qz] = [px * l2 - bx * along, py * l2 - by * along, pz * l2 - bz * along];
  const x2 = qx * qx + qy * qy + qz * qz;
  const y2 = along * along * l2;
  const z2 = past * past * l2;
  const k = sign(rr) * rr * rr * x2;
  if (sign(past) * a2 * z2 > k) return sqrt(x2 + z2) / l2 - r2;
  if (sign(along) * a2 * y2 < k) return sqrt(x2 + y2) / l2 - r1;
  return (sqrt((x2 * a2) / l2) + along * rr) / l2 - r1;
}

export function roundBox(x: number, y: number, z: number, [cx, cy, cz]: Vec, [bx, by, bz]: Vec, radius: number) {
  const [qx, qy, qz] = [abs(x - cx) - bx + radius, abs(y - cy) - by + radius, abs(z - cz) - bz + radius];
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - radius;
}

/** A ring lying flat around the vertical axis. */
export const ring = (x: number, y: number, z: number, height: number, radius: number, thickness: number) =>
  hypot(hypot(x, z) - radius, y - height) - thickness;

export function star(x: number, y: number, radius: number, inner: number) {
  const [k1x, k1y] = [0.809016994, -0.587785252];
  x = abs(x);
  let d = 2 * max(k1x * x + k1y * y, 0);
  x -= d * k1x;
  y -= d * k1y;
  d = 2 * max(-k1x * x + k1y * y, 0);
  x += d * k1x;
  y -= d * k1y;
  x = abs(x);
  y -= radius;
  const [bx, by] = [inner * -k1y, inner * k1x - 1];
  const h = min(radius, max(0, (x * bx + y * by) / (bx * bx + by * by)));
  return hypot(x - bx * h, y - by * h) * sign(y * bx - x * by);
}

/** These turn the point, so the shape turns the other way. */
export const turnX = ([x, y, z]: Vec, a: number): Vec => [x, cos(a) * y + sin(a) * z, -sin(a) * y + cos(a) * z];
export const turnY = ([x, y, z]: Vec, a: number): Vec => [cos(a) * x - sin(a) * z, y, sin(a) * x + cos(a) * z];
export const turnZ = ([x, y, z]: Vec, a: number): Vec => [cos(a) * x + sin(a) * y, -sin(a) * x + cos(a) * y, z];
