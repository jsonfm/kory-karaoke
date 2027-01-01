/**
 * Turns the shapes of the singers into the small models that the app downloads.
 *
 *     bun tools/characters/build.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { BAND } from '../../src/shared/band/characters';
import { MATERIALS } from '../../src/shared/band/materials';
import type { Shape, Vec } from './sdf';
import { BODY, GLASSES, HAND, HEADS, OUTFITS, SKULL, type Piece } from './shapes';

const OUTPUT = new URL('../../src/shared/band/models/', import.meta.url).pathname;
const HEAD_HEIGHT = 2.3;
/** Positions fit in 16 bits. The app divides by the same number. */
const UNITS = 8000;
/** How far the simplified surface may be from the real one. */
const MAX_ERROR = 0.0035;
const RAYS = 40;
const RAY_LENGTH = 1.6;

type Mesh = { positions: number[]; normals: number[]; light: number[]; materials: number[]; triangles: number[] };

const EDGES: [Vec, Vec][] = [];
for (let corner = 0; corner < 8; corner++)
  for (const axis of [1, 2, 4])
    if (!(corner & axis)) EDGES.push([bits(corner), bits(corner | axis)]);
function bits(corner: number): Vec {
  return [corner & 1, (corner >> 1) & 1, (corner >> 2) & 1];
}

function normalOf(shape: Shape, [x, y, z]: Vec): Vec {
  const e = 0.004;
  const n: Vec = [shape(x + e, y, z) - shape(x - e, y, z), shape(x, y + e, z) - shape(x, y - e, z), shape(x, y, z + e) - shape(x, y, z - e)];
  const length = Math.hypot(...n) || 1;
  return [n[0] / length, n[1] / length, n[2] / length];
}

/** The box that holds the surface, found with large cells. */
function boundsOf(shape: Shape): [Vec, Vec] {
  const cell = 0.1;
  const low: Vec = [9, 9, 9];
  const high: Vec = [-9, -9, -9];
  for (let x = -2; x <= 2; x += cell)
    for (let y = -2; y <= 4.5; y += cell)
      for (let z = -2; z <= 2; z += cell) {
        if (shape(x, y, z) > cell) continue;
        [x, y, z].forEach((value, i) => {
          low[i] = Math.min(low[i], value - 2 * cell);
          high[i] = Math.max(high[i], value + 2 * cell);
        });
      }
  return [low, high];
}

/** Surface nets: one point in every cell that the surface crosses. */
function polygonize(shape: Shape, cell: number) {
  const [low, high] = boundsOf(shape);
  const size = low.map((value, i) => Math.ceil((high[i] - value) / cell) + 1);
  const at = (i: number, j: number, k: number) => i + size[0] * (j + size[1] * k);
  const distances = new Float32Array(size[0] * size[1] * size[2]);
  for (let k = 0; k < size[2]; k++)
    for (let j = 0; j < size[1]; j++)
      for (let i = 0; i < size[0]; i++) distances[at(i, j, k)] = shape(low[0] + i * cell, low[1] + j * cell, low[2] + k * cell);

  const points: Vec[] = [];
  const pointAt = new Int32Array(distances.length).fill(-1);
  for (let k = 0; k < size[2] - 1; k++)
    for (let j = 0; j < size[1] - 1; j++)
      for (let i = 0; i < size[0] - 1; i++) {
        let crossings = 0;
        const sum: Vec = [0, 0, 0];
        for (const [a, b] of EDGES) {
          const from = distances[at(i + a[0], j + a[1], k + a[2])];
          const to = distances[at(i + b[0], j + b[1], k + b[2])];
          if (from < 0 === to < 0) continue;
          crossings++;
          for (let axis = 0; axis < 3; axis++) sum[axis] += a[axis] + ((b[axis] - a[axis]) * from) / (from - to);
        }
        if (!crossings) continue;
        let point: Vec = [low[0] + (i + sum[0] / crossings) * cell, low[1] + (j + sum[1] / crossings) * cell, low[2] + (k + sum[2] / crossings) * cell];
        for (let round = 0; round < 3; round++) {
          const normal = normalOf(shape, point);
          const move = Math.max(-cell / 2, Math.min(cell / 2, shape(...point)));
          point = [point[0] - normal[0] * move, point[1] - normal[1] * move, point[2] - normal[2] * move];
        }
        pointAt[at(i, j, k)] = points.length;
        points.push(point);
      }

  const triangles: number[] = [];
  const steps: Vec[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 1; k < size[2] - 1; k++)
    for (let j = 1; j < size[1] - 1; j++)
      for (let i = 1; i < size[0] - 1; i++) {
        const inside = distances[at(i, j, k)] < 0;
        steps.forEach((step, axis) => {
          if (inside === distances[at(i + step[0], j + step[1], k + step[2])] < 0) return;
          const [u, v] = [steps[(axis + 1) % 3], steps[(axis + 2) % 3]];
          const quad = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => pointAt[at(i - a * u[0] - b * v[0], j - a * u[1] - b * v[1], k - a * u[2] - b * v[2])]);
          const [p, q, r, s] = inside ? quad : quad.reverse();
          triangles.push(p, q, r, p, r, s);
        });
      }
  return { points, triangles };
}

/** Evenly spread directions around +Z, more of them near it, as light falls on a surface. */
const DIRECTIONS = Array.from({ length: RAYS }, (_, i): Vec => {
  const radius = Math.sqrt((i + 0.5) / RAYS);
  const angle = i * Math.PI * (3 - Math.sqrt(5));
  return [radius * Math.cos(angle), radius * Math.sin(angle), Math.sqrt(1 - radius * radius)];
});

/** Share of the light around that reaches a point, from 0 to 1. */
function lightAt(scene: Shape, point: Vec, normal: Vec) {
  const side: Vec = Math.abs(normal[1]) < 0.9 ? [normal[2], 0, -normal[0]] : [0, -normal[2], normal[1]];
  const length = Math.hypot(...side);
  const u = side.map((value) => value / length);
  const v = [normal[1] * u[2] - normal[2] * u[1], normal[2] * u[0] - normal[0] * u[2], normal[0] * u[1] - normal[1] * u[0]];
  let free = 0;
  for (const [a, b, c] of DIRECTIONS) {
    const ray = [0, 1, 2].map((i) => a * u[i] + b * v[i] + c * normal[i]);
    let travelled = 0.05;
    while (travelled < RAY_LENGTH) {
      const distance = scene(point[0] + ray[0] * travelled, point[1] + ray[1] * travelled, point[2] + ray[2] * travelled);
      if (distance < 0.004) break;
      travelled += Math.max(distance, 0.02);
    }
    free += Math.min(1, travelled / RAY_LENGTH) ** 2;
  }
  return free / RAYS;
}

const lower = (shape: Shape): Shape => (x, y, z) => shape(x, y - HEAD_HEIGHT, z);
const union = (shapes: Shape[]): Shape => (x, y, z) => {
  let nearest = Infinity;
  for (const shape of shapes) nearest = Math.min(nearest, shape(x, y, z));
  return nearest;
};

/** `lift` moves the pieces to the place of the scene where their light is measured. */
function build(pieces: Piece[], scene: Shape, lift = 0): Mesh {
  const mesh: Mesh = { positions: [], normals: [], light: [], materials: [], triangles: [] };
  pieces.forEach((piece, index) => {
    const { points, triangles } = polygonize(piece.shape, piece.cell);
    const others = union(pieces.filter((_, other) => other !== index).map(({ shape }) => shape));
    const hidden = points.map((point) => others(...point) < -0.03);
    const visible: number[] = [];
    for (let i = 0; i < triangles.length; i += 3) {
      const triangle = triangles.slice(i, i + 3);
      if (!triangle.every((point) => hidden[point])) visible.push(...triangle);
    }
    const [simple] = MeshoptSimplifier.simplify(new Uint32Array(visible), new Float32Array(points.flat()), 3, 0, MAX_ERROR, ['ErrorAbsolute']);
    const renamed = new Map<number, number>();
    const base = mesh.positions.length / 3;
    for (const old of simple) {
      if (!renamed.has(old)) {
        renamed.set(old, base + renamed.size);
        const point = points[old];
        const normal = normalOf(piece.shape, point);
        mesh.positions.push(...point);
        mesh.normals.push(...normal);
        mesh.light.push(lightAt(scene, [point[0], point[1] + lift, point[2]], normal));
        mesh.materials.push(MATERIALS.indexOf(piece.material));
      }
      mesh.triangles.push(renamed.get(old)!);
    }
  });
  return mesh;
}

/** The head is a plain ball: its mouth and its grille are painted by the GPU. Only the shade of the hair is stored. */
function buildSkull(scene: Shape): Mesh {
  const [columns, rows] = [48, 32];
  const mesh: Mesh = { positions: [], normals: [], light: [], materials: [], triangles: [] };
  for (let row = 0; row <= rows; row++)
    for (let column = 0; column <= columns; column++) {
      const [up, around] = [(row / rows) * Math.PI, (column / columns) * 2 * Math.PI];
      const point: Vec = [-Math.sin(around) * Math.sin(up), Math.cos(up), -Math.cos(around) * Math.sin(up)];
      mesh.positions.push(...point);
      mesh.normals.push(...point);
      mesh.light.push(lightAt(scene, [point[0], point[1] + HEAD_HEIGHT, point[2]], point));
      mesh.materials.push(MATERIALS.indexOf('skin'));
      if (row === rows || column === columns) continue;
      const first = row * (columns + 1) + column;
      if (row > 0) mesh.triangles.push(first, first + columns + 1, first + 1);
      if (row < rows - 1) mesh.triangles.push(first + 1, first + columns + 1, first + columns + 2);
    }
  return mesh;
}

/** The sizes of every mesh, then its positions, triangles, normals with their light, and materials. `loadModel` reads it. */
function save(name: string, meshes: Mesh[]) {
  const blocks: ArrayBufferView[] = [Uint32Array.from([meshes.length, ...meshes.flatMap((mesh) => [mesh.light.length, mesh.triangles.length])])];
  for (const mesh of meshes) {
    const padded = Math.ceil(mesh.materials.length / 4) * 4;
    blocks.push(
      Int16Array.from({ length: mesh.light.length * 4 }, (_, i) => (i % 4 === 3 ? 0 : Math.round(mesh.positions[Math.floor(i / 4) * 3 + (i % 4)] * UNITS))),
      Int8Array.from({ length: mesh.light.length * 4 }, (_, i) => Math.round(127 * (i % 4 === 3 ? mesh.light[Math.floor(i / 4)] : mesh.normals[Math.floor(i / 4) * 3 + (i % 4)]))),
      Uint8Array.from({ length: padded }, (_, i) => mesh.materials[i] ?? 0),
      Uint16Array.from({ length: Math.ceil(mesh.triangles.length / 2) * 2 }, (_, i) => mesh.triangles[i] ?? 0),
    );
  }
  const file = Buffer.concat(blocks.map((block) => Buffer.from(block.buffer, block.byteOffset, block.byteLength)));
  writeFileSync(`${OUTPUT}${name}.bin`, file);
  const triangles = meshes.reduce((sum, mesh) => sum + mesh.triangles.length / 3, 0);
  console.log(name.padEnd(10), `${triangles} triangles, ${Math.round(file.length / 1024)} KB, ${Math.round(Bun.gzipSync(file).length / 1024)} KB compressed`);
}

mkdirSync(OUTPUT, { recursive: true });
await MeshoptSimplifier.ready;
const nothing: Shape = () => Infinity;
save('shared', [build(HAND, union(HAND.map(({ shape }) => shape))), build(GLASSES, nothing)]);
const only = process.argv[2];
for (const { id, hair, outfit } of BAND) {
  if (only && id !== only) continue;
  const head: Piece[] = HEADS[hair];
  const body = [...BODY, ...OUTFITS[outfit]] as Piece[];
  const scene = union([lower(SKULL), ...head.map(({ shape }) => lower(shape)), ...body.map(({ shape }) => shape)]);
  save(id, [build(body, scene), build(head, scene, HEAD_HEIGHT), buildSkull(scene)]);
}
