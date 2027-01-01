import { MeshoptSimplifier } from 'meshoptimizer';
import { CatmullRomCurve3, Color, ExtrudeGeometry, Matrix4, Object3D, Shape as Outline, Vector3, type BufferGeometry } from 'three';
import { LIGHTS, SURFACES, type Light, type Surface } from '../../src/shared/band/materials';
import { add, clamp, cross, dot, lightAt, normalOf, scale, sub, TURN, unit, type Shape, type Vec } from './space';

await MeshoptSimplifier.ready;

const BLOCK = 8;
/** How far the finished surface may be from the modeled one. */
const MAX_ERROR = 0.004;

/** Surface nets over the blocks of a grid that are near the surface. Returns one point in every cell that the surface crosses. */
function polygonize(shape: Shape, low: Vec, high: Vec, cell: number) {
  const [nx, ny, nz] = low.map((value, i) => Math.ceil((high[i] - value) / cell / BLOCK) * BLOCK + 1);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const placeOf = (i: number, j: number, k: number): Vec => [low[0] + i * cell, low[1] + j * cell, low[2] + k * cell];
  const distances = new Float32Array(nx * ny * nz);
  const near = new Uint8Array(distances.length);
  const far = cell * BLOCK * 1.18 + cell * 2;
  for (let k = 0; k < nz; k += BLOCK)
    for (let j = 0; j < ny; j += BLOCK)
      for (let i = 0; i < nx; i += BLOCK) {
        const middle = shape(placeOf(i + BLOCK / 2, j + BLOCK / 2, k + BLOCK / 2));
        for (let z = k; z < Math.min(k + BLOCK, nz); z++)
          for (let y = j; y < Math.min(j + BLOCK, ny); y++)
            for (let x = i; x < Math.min(i + BLOCK, nx); x++) {
              const skip = Math.abs(middle) > far;
              distances[at(x, y, z)] = skip ? middle : shape(placeOf(x, y, z));
              near[at(x, y, z)] = skip ? 0 : 1;
            }
      }

  const points: Vec[] = [];
  const normals: Vec[] = [];
  const pointAt = new Int32Array(distances.length).fill(-1);
  const corners = Array.from({ length: 8 }, (_, c) => at(c & 1, (c >> 1) & 1, c >> 2));
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const cellAt = at(i, j, k);
        if (!near[cellAt]) continue;
        let crossings = 0;
        const sum: Vec = [0, 0, 0];
        for (let corner = 0; corner < 8; corner++)
          for (const bit of [1, 2, 4]) {
            if (corner & bit) continue;
            const [from, to] = [distances[cellAt + corners[corner]], distances[cellAt + corners[corner | bit]]];
            if (from < 0 === to < 0) continue;
            crossings++;
            const part = from / (from - to);
            [1, 2, 4].forEach((other, axis) => (sum[axis] += (corner & other ? 1 : 0) + (bit === other ? part : 0)));
          }
        if (!crossings) continue;
        let point = placeOf(i + sum[0] / crossings, j + sum[1] / crossings, k + sum[2] / crossings);
        for (let round = 0; round < 2; round++) point = add(point, normalOf(shape, point, cell * 0.2), -clamp(shape(point), -cell * 0.6, cell * 0.6));
        pointAt[cellAt] = points.length;
        points.push(point);
        normals.push(normalOf(shape, point, cell * 0.2));
      }

  const triangles: number[] = [];
  const steps = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const cellAt = at(i, j, k);
        if (!near[cellAt]) continue;
        const inside = distances[cellAt] < 0;
        steps.forEach((ahead, axis) => {
          if (inside === distances[cellAt + ahead] < 0) return;
          const [u, v] = [steps[(axis + 1) % 3], steps[(axis + 2) % 3]];
          const [a, b, c, d] = [cellAt, cellAt - u, cellAt - u - v, cellAt - v].map((index) => pointAt[index]);
          if (Math.min(a, b, c, d) < 0) return;
          triangles.push(...(inside ? [a, b, c, a, c, d] : [a, d, c, a, c, b]));
        });
      }
  return { points, normals, triangles };
}

export type Mesh = { positions: number[]; normals: number[]; shades: number[]; colors: number[]; uvs: number[]; kinds: number[]; triangles: number[] };

export type Paint = {
  /** In linear light. */
  color: Vec | ((p: Vec, u: number, v: number) => Vec);
  light?: Light;
  surface?: Surface;
  /** How deep its relief is. */
  depth?: number;
  /** Share of the light that reaches each point. By default, what the scene of the mesh lets through. */
  shade?: (p: Vec, normal: Vec, v: number) => number;
  /** How bright it is next to the skin, for what turns gold with the power. */
  skin?: number | ((v: number) => number);
  at?: Matrix4;
};
type Tiled = Paint & { uv: (p: Vec) => [number, number] };
export type Strand = Paint & { rings?: number; sides?: number; flat?: number; out?: (p: Vec) => Vec; repeat?: [number, number] };

export const color = (hex: string) => new Color(hex).toArray() as Vec;
export const lit = () => 1;

/** Gathers the pieces of a singer that move together, so the GPU draws them at once. */
export class MeshBuilder {
  private readonly mesh: Mesh = { positions: [], normals: [], shades: [], colors: [], uvs: [], kinds: [], triangles: [] };
  /** `bend` changes fast where the app bends the mesh, so its triangles stay there. */
  constructor(private readonly scene?: Shape, private readonly bend: (p: Vec) => number = () => 0) {}

  put(points: Vec[], normals: Vec[], uvs: [number, number][], triangles: ArrayLike<number>, paint: Paint) {
    const { mesh } = this;
    const { light = 'skin', surface = 'plain', depth = 1, skin = 0, at, shade } = paint;
    const base = mesh.positions.length / 3;
    points.forEach((point, i) => {
      const [u, v] = uvs[i];
      const p = at ? (new Vector3(...point).applyMatrix4(at).toArray() as Vec) : point;
      const normal = at ? (new Vector3(...normals[i]).transformDirection(at).toArray() as Vec) : normals[i];
      mesh.positions.push(...p);
      mesh.normals.push(...normal);
      mesh.shades.push(shade ? shade(p, normal, v) : this.scene ? lightAt(this.scene, p, normal) : 1);
      mesh.colors.push(...(typeof paint.color === 'function' ? paint.color(p, u, v) : paint.color), typeof skin === 'function' ? skin(v) : skin);
      mesh.uvs.push(u, v);
      mesh.kinds.push(LIGHTS.indexOf(light), SURFACES.indexOf(surface), depth);
    });
    for (let i = 0; i < triangles.length; i++) mesh.triangles.push(base + triangles[i]);
  }

  /** A sheet given by a function of two coordinates from 0 to 1. `flip` turns its front to the other side. */
  sheet(placeOf: (u: number, v: number) => Vec, columns: number, rows: number, { repeat = [1, 1], flip, ...paint }: Paint & { repeat?: [number, number]; flip?: boolean }) {
    const points: Vec[] = [];
    const normals: Vec[] = [];
    const uvs: [number, number][] = [];
    const triangles: number[] = [];
    const e = 0.004;
    for (let row = 0; row <= rows; row++)
      for (let column = 0; column <= columns; column++) {
        const [u, v] = [column / columns, row / rows];
        const [across, down] = [sub(placeOf(u + e, v), placeOf(u - e, v)), sub(placeOf(u, v + e), placeOf(u, v - e))];
        points.push(placeOf(u, v));
        normals.push(unit(flip ? cross(down, across) : cross(across, down)));
        uvs.push([u * repeat[0], v * repeat[1]]);
        if (row === rows || column === columns) continue;
        const first = row * (columns + 1) + column;
        const below = first + columns + 1;
        triangles.push(...(flip ? [first, below, first + 1, first + 1, below, below + 1] : [first, first + 1, below, first + 1, below + 1, below]));
      }
    this.put(points, normals, uvs, triangles, paint);
  }

  /** A band around the vertical axis. `outline` gives its radius and height. */
  band(outline: (v: number) => [number, number], rows: number, paint: Paint & { repeat?: [number, number] }) {
    this.sheet((u, v) => {
      const [radius, y] = outline(v);
      return [Math.sin(u * TURN) * radius, y, Math.cos(u * TURN) * radius];
    }, 48, rows, { ...paint, flip: true });
  }

  /** A lock, a cord or a brow: a path with its own width. */
  strand(path: Vec[], width: number | ((along: number) => number), { rings = 16, sides = 8, flat = 1, out = () => [0, 0, 1], ...paint }: Strand) {
    const curve = new CatmullRomCurve3(path.map((p) => new Vector3(...p)));
    const placeAt = (t: number) => curve.getPoint(clamp(t)).toArray() as Vec;
    const heading = (t: number) => unit(sub(placeAt(t + 0.01), placeAt(t - 0.01)));
    const widthAt = typeof width === 'function' ? width : () => width;
    // Its side is carried along the path, so the lock never twists
    const count = 48;
    const across: Vec[] = [];
    const start = count / 4;
    across[start] = unit(cross(heading(start / count), out(placeAt(start / count))));
    const carry = (from: number, to: number) => {
      const way = heading(to / count);
      across[to] = unit(add(across[from], way, -dot(across[from], way)));
    };
    for (let i = start; i < count; i++) carry(i, i + 1);
    for (let i = start; i > 0; i--) carry(i, i - 1);
    this.sheet((u, v) => {
      const way = heading(v);
      const x = clamp(v) * count;
      const i = Math.min(count - 1, Math.floor(x));
      const blend = add(scale(across[i], 1 - x + i), across[i + 1], x - i);
      const side = unit(add(blend, way, -dot(blend, way)));
      const radius = widthAt(clamp(v));
      return add(add(placeAt(v), side, Math.cos(u * TURN) * radius), cross(side, way), Math.sin(u * TURN) * radius * flat);
    }, sides, rings, { ...paint, flip: true });
  }

  /** A smooth shape with about `target` triangles, lit as the fine one. */
  solid(shape: Shape, low: Vec, high: Vec, cell: number, target: number, { uv, ...paint }: Tiled) {
    const { points, normals, triangles } = polygonize(shape, low, high, cell);
    const uvs = points.map(uv);
    const attributes = Float32Array.from(points.flatMap((_, i) => [...normals[i], ...uvs[i], this.bend(points[i])]));
    const [simple] = MeshoptSimplifier.simplifyWithAttributes(
      Uint32Array.from(triangles), Float32Array.from(points.flat()), 3, attributes, 6, [0.35, 0.35, 0.35, 0.02, 0.02, 0.35], null, target * 3, 0.05,
    );
    const renamed = new Map<number, number>();
    for (const old of simple) if (!renamed.has(old)) renamed.set(old, renamed.size);
    const used = [...renamed.keys()];
    this.put(used.map((i) => points[i]), used.map((i) => normals[i]), used.map((i) => uvs[i]), simple.map((old) => renamed.get(old)!), paint);
  }

  /** A ready-made shape of three.js. */
  ready(geometry: BufferGeometry, paint: Paint) {
    const { position, normal, uv } = geometry.attributes;
    const indexes = Array.from({ length: position.count }, (_, i) => i);
    this.put(
      indexes.map((i) => [position.getX(i), position.getY(i), position.getZ(i)]),
      indexes.map((i) => [normal.getX(i), normal.getY(i), normal.getZ(i)]),
      indexes.map((i) => [uv?.getX(i) ?? 0, uv?.getY(i) ?? 0]),
      geometry.index?.array ?? indexes,
      paint,
    );
  }

  /** Without the triangles whose three corners are `hidden`, nor the points that nobody uses then. */
  finish(hidden: (p: Vec) => boolean = () => false): Mesh {
    const { mesh } = this;
    const pointAt = (i: number) => mesh.positions.slice(i * 3, i * 3 + 3) as Vec;
    const covered = mesh.shades.map((_, i) => hidden(pointAt(i)));
    const seen: number[] = [];
    for (let t = 0; t < mesh.triangles.length; t += 3) {
      const triangle = mesh.triangles.slice(t, t + 3);
      if (triangle.every((i) => covered[i])) continue;
      const [a, b, c] = triangle.map(pointAt);
      // Where a sheet ends in a point, some of its triangles have no area
      if (Math.hypot(...cross(sub(b, a), sub(c, a))) > 1e-7) seen.push(...triangle);
    }
    const attributes = Float32Array.from(covered.flatMap((_, i) => [...mesh.normals.slice(i * 3, i * 3 + 3), ...mesh.colors.slice(i * 4, i * 4 + 4), mesh.shades[i], this.bend(pointAt(i))]));
    const [simple] = MeshoptSimplifier.simplifyWithAttributes(
      Uint32Array.from(seen), Float32Array.from(mesh.positions), 3, attributes, 9, [0.02, 0.02, 0.02, 0.02, 0.02, 0.02, 0.02, 0.01, 0.1], null, 0, MAX_ERROR, ['ErrorAbsolute'],
    );

    const result: Mesh = { positions: [], normals: [], shades: [], colors: [], uvs: [], kinds: [], triangles: [] };
    const renamed = new Map<number, number>();
    for (const i of simple) {
      if (!renamed.has(i)) {
        renamed.set(i, renamed.size);
        result.positions.push(...pointAt(i));
        result.normals.push(...mesh.normals.slice(i * 3, i * 3 + 3));
        result.shades.push(mesh.shades[i]);
        result.colors.push(...mesh.colors.slice(i * 4, i * 4 + 4));
        result.uvs.push(...mesh.uvs.slice(i * 2, i * 2 + 2));
        result.kinds.push(...mesh.kinds.slice(i * 3, i * 3 + 3));
      }
      result.triangles.push(renamed.get(i)!);
    }
    return result;
  }
}

/** Moves a shape that looks to the front to a place, and turns it to look in a direction. */
export function place(p: Vec, direction: Vec = [0, 0, 1], tilt = 0) {
  const object = new Object3D();
  object.position.set(...p);
  object.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...unit(direction)));
  object.rotateZ(tilt);
  object.updateMatrix();
  return object.matrix;
}
export function turned(p: Vec, rotation: Vec) {
  const object = new Object3D();
  object.position.set(...p);
  object.rotation.set(...rotation);
  object.updateMatrix();
  return object.matrix;
}

export function star(radius: number, depth: number, bevel: number) {
  const outline = new Outline();
  for (let i = 0; i < 10; i++) {
    const [angle, reach] = [Math.PI / 2 + (i * Math.PI) / 5, i % 2 ? radius * 0.54 : radius];
    if (i) outline.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    else outline.moveTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
  }
  outline.closePath();
  return new ExtrudeGeometry(outline, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 }).translate(0, 0, -depth / 2);
}
