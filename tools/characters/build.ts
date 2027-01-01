/**
 * Builds the small models that the app downloads.
 *
 *     bun tools/characters/build.ts [singer]
 *
 * Run tools/characters/photos.ts after it.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Color } from 'three';
import { BAND } from '../../src/shared/band/characters';
import { HEAD_HEIGHT, PARTS, SHARED_PARTS, UNITS } from '../../src/shared/band/materials';
import { buildArm, buildBrow, buildCollar, buildEye, buildGlasses, buildLid, buildSkull } from './body';
import { OUTFITS } from './clothes';
import { Hair, HAIRDOS, head } from './hair';
import { color, MeshBuilder, type Mesh } from './mesh';
import { DESIGNS } from './singers';
import { scale } from './space';

const OUTPUT = new URL('../../src/shared/band/models/', import.meta.url).pathname;

/** The sizes of every mesh, then for each one: positions, tiles, normals with their light, colors with their skin, kinds and triangles. src/shared/band/models.ts reads it. */
function save(name: string, meshes: Mesh[]) {
  const blocks: ArrayBufferView[] = [Uint32Array.from(meshes.flatMap((mesh) => [mesh.shades.length, mesh.triangles.length]))];
  for (const { positions, normals, shades, colors, uvs, kinds, triangles } of meshes) {
    const four = (values: number[], last: (i: number) => number) => shades.flatMap((_, i) => [...values.slice(i * 3, i * 3 + 3), last(i)]);
    const tint = new Color();
    blocks.push(
      Int16Array.from(four(positions, () => 0), (value) => Math.round(value * UNITS.position)),
      Int16Array.from(uvs, (value) => Math.round(value * UNITS.uv)),
      Int8Array.from(four(normals, (i) => shades[i]), (value) => Math.round(value * 127)),
      Uint8ClampedArray.from(shades.flatMap((_, i) => {
        tint.fromArray(colors, i * 4).convertLinearToSRGB();
        return [tint.r, tint.g, tint.b, colors[i * 4 + 3]];
      }), (value) => Math.round(value * 255)),
      Uint8Array.from(shades.flatMap((_, i) => [kinds[i * 3], kinds[i * 3 + 1], Math.round(kinds[i * 3 + 2] * UNITS.depth), 0])),
      Uint16Array.from({ length: Math.ceil(triangles.length / 2) * 2 }, (_, i) => triangles[i] ?? 0),
    );
  }
  const file = Buffer.concat(blocks.map((block) => Buffer.from(block.buffer, block.byteOffset, block.byteLength)));
  writeFileSync(`${OUTPUT}${name}.bin`, file);
  const count = meshes.map((mesh) => mesh.triangles.length / 3);
  console.log(name.padEnd(10), `${count.reduce((a, b) => a + b)} triangles (${count.join(' ')}), ${Math.round(file.length / 1024)} KB, ${Math.round(Bun.gzipSync(file).length / 1024)} KB compressed`);
}

mkdirSync(OUTPUT, { recursive: true });
const only = process.argv[2];
if (!only) {
  const shared: Record<(typeof SHARED_PARTS)[number], Mesh> = { collar: buildCollar(), eye: buildEye(), glasses: buildGlasses() };
  save('shared', SHARED_PARTS.map((part) => shared[part]));
}
for (const { id, skin: tint, eyes } of BAND) {
  if (only && id !== only) continue;
  const { hair: shades, shadow, lashes, tilt, arms } = DESIGNS[id];
  const skin = color(tint);

  const hairdo = HAIRDOS[id];
  const hair = new Hair(shades, hairdo.glossy);
  hairdo.build(hair);
  hair.weave(hairdo.upright);

  const outfit = OUTFITS[id];
  const collar = ([x, y, z]: [number, number, number]) => Math.abs(Math.hypot(x, z) - 0.57) - 0.07 + Math.max(0, Math.abs(y - 1.415) - 0.07);
  const body = new MeshBuilder((p) => Math.min(outfit.shape(p), collar(p), head([p[0], p[1] - HEAD_HEIGHT, p[2]]), p[1]));
  outfit.wear(body);

  const lids = { shadow: shadow ? color(shadow) : scale(skin, 0.55), lashes, tilt, size: eyes.size };
  const meshes: Record<(typeof PARTS)[number], Mesh> = {
    body: body.finish(),
    hair: hair.mesh.finish(hair.hides),
    skull: buildSkull(skin, hair),
    leftLid: buildLid(-1, skin, lids),
    rightLid: buildLid(1, skin, lids),
    leftBrow: buildBrow(-1, hair, lashes),
    rightBrow: buildBrow(1, hair, lashes),
    leftArm: buildArm(-1, skin, arms),
    rightArm: buildArm(1, skin, arms),
  };
  save(id, PARTS.map((part) => meshes[part]));
}
