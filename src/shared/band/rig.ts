import {
  BufferAttribute, BufferGeometry, Color, GLSL3, Group, LatheGeometry, Matrix4, Mesh, RawShaderMaterial, SphereGeometry, Vector2, Vector3, Vector4,
} from 'three';
import type { Look } from './acting';
import type { Character } from './characters';
import { MATERIALS, type Material } from './materials';
import { SOLID_FRAGMENT, SOLID_VERTEX } from './shaders';

const FILES = import.meta.glob<string>('./models/*.bin', { query: '?url', import: 'default', eager: true });
/** As in tools/characters/build.ts */
const UNITS = 8000;
export const HEAD_HEIGHT = 2.3;
const EYE = { x: 0.29, y: 0.17, z: 0.8, radius: 0.31 };
const SHOULDER = new Vector3(0.42, 1.2, 0.05);
const BONE = 0.55;
const SLEEVES = { none: 0, short: 0.172, long: 0.172, thick: 0.215 };
const GOLD = '#ffb627';

const ROUGHNESS: Record<Material, number> = {
  grip: 0.36, skin: 0.4, hair: 0.36, gold: 0.22, cloth: 0.5, trim: 0.5, shoe: 0.35, white: 0.2, lens: 0.1, straw: 0.7, sequins: 0.25, floral: 0.7, feathers: 0.95,
};
const SHARED_COLORS: Partial<Record<Material, string>> = { grip: '#2f2746', gold: '#ffd682', white: '#f5f1ea', lens: '#1a1524', straw: '#e4c491' };

const linear = (hex: string) => {
  const { r, g, b } = new Color(hex);
  return new Vector3(r, g, b);
};

function geometryOf(positions: Int16Array, normals: Int8Array, materials: Uint8Array, triangles: Uint16Array) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 4));
  geometry.setAttribute('normal', new BufferAttribute(normals, 4, true));
  geometry.setAttribute('material', new BufferAttribute(materials, 1));
  geometry.setIndex(new BufferAttribute(triangles, 1));
  return geometry;
}

/** Gives a shape from three.js the format of the models. */
function convert(shape: BufferGeometry, material: Material) {
  const { position, normal } = shape.attributes;
  const four = (values: ArrayLike<number>, scale: number, last: number) => Array.from({ length: position.count * 4 }, (_, i) => (i % 4 === 3 ? last : Math.round(values[Math.floor(i / 4) * 3 + (i % 4)] * scale)));
  return geometryOf(
    Int16Array.from(four(position.array, UNITS, 0)),
    Int8Array.from(four(normal.array, 127, 120)),
    new Uint8Array(position.count).fill(MATERIALS.indexOf(material)),
    Uint16Array.from(shape.index!.array),
  );
}

/** A rounded stick that grows up from the origin. */
function stick(material: Material, bottom: number, top = bottom, length = BONE) {
  const outline: Vector2[] = [];
  for (let i = 0; i <= 6; i++) outline.push(new Vector2(Math.sin((i / 12) * Math.PI) * bottom, -Math.cos((i / 12) * Math.PI) * bottom));
  for (let i = 0; i <= 6; i++) outline.push(new Vector2(Math.cos((i / 12) * Math.PI) * top, length + Math.sin((i / 12) * Math.PI) * top));
  return convert(new LatheGeometry(outline, 18), material);
}

const downloads = new Map<string, Promise<BufferGeometry[]>>();
/** The meshes of a file from tools/characters/build.ts. Each file is downloaded once. */
function loadModel(name: string) {
  const load = async () => {
    const response = await fetch(FILES[`./models/${name}.bin`]);
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    const file = await response.arrayBuffer();
    const count = new Uint32Array(file, 0, 1)[0];
    const sizes = new Uint32Array(file, 4, count * 2);
    let at = 4 + count * 8;
    const take = <T>(View: new (buffer: ArrayBuffer, offset: number, length: number) => T, length: number, bytes: number) => {
      const view = new View(file, at, length);
      at += bytes;
      return view;
    };
    return Array.from({ length: count }, (_, i) => {
      const [points, corners] = [sizes[i * 2], sizes[i * 2 + 1]];
      return geometryOf(
        take(Int16Array, points * 4, points * 8),
        take(Int8Array, points * 4, points * 4),
        take(Uint8Array, points, Math.ceil(points / 4) * 4),
        take(Uint16Array, corners, Math.ceil(corners / 2) * 4),
      );
    });
  };
  const download = downloads.get(name) ?? load();
  downloads.set(name, download);
  download.catch(() => downloads.delete(name));
  return download;
}

const eyeball = convert(new SphereGeometry(EYE.radius, 32, 24), 'white');
const upperArm = stick('skin', 0.115, 0.11);
const forearm = stick('skin', 0.11, 0.1);
const eyebrow = stick('hair', 0.056, 0.034, 0.33);

const UP = new Vector3(0, 1, 0);
const FRONT = new Vector3(0, 0, 1);

/** Lays a stick between two points. */
function lay(mesh: Mesh, from: Vector3, to: Vector3, length = BONE) {
  const along = to.clone().sub(from);
  mesh.position.copy(from);
  mesh.scale.y = along.length() / length;
  mesh.quaternion.setFromUnitVectors(UP, along.normalize());
}

export type Rig = { root: Group; move(look: Look, place: { energy: number; full: boolean; floor: number }): void; dispose(): void };

export async function createRig(character: Character): Promise<Rig> {
  const [[body, hair, skull], [hand, glasses]] = await Promise.all([loadModel(character.id), loadModel('shared')]);

  /** Made for this singer alone. */
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(resource: T) => {
    owned.push(resource);
    return resource;
  };

  const palette = MATERIALS.map((material) => {
    const { x, y, z } = linear(character.colors[material] ?? SHARED_COLORS[material] ?? '#ffffff');
    return new Vector4(x, y, z, ROUGHNESS[material]);
  });
  const skinColor = linear(character.colors.skin!).multiplyScalar(0.8);
  const goldColor = linear(GOLD);
  const skin = palette[MATERIALS.indexOf('skin')];
  const paint = (part: 'BODY' | 'SKULL' | 'EYE', uniforms: Record<string, { value: unknown }> = {}) =>
    own(new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: SOLID_VERTEX,
      fragmentShader: SOLID_FRAGMENT,
      defines: { [part]: 1 },
      uniforms: { palette: { value: palette }, trim: { value: linear(character.colors.trim ?? '#ffffff') }, ...uniforms },
    }));
  const solid = paint('BODY');

  const root = new Group();
  const head = new Group();
  head.position.y = HEAD_HEIGHT;
  head.rotation.order = 'YXZ';
  const add = (to: Group, geometry: BufferGeometry, material = solid) => {
    const mesh = new Mesh(geometry, material);
    // Their points are not in the units that three.js would measure
    mesh.frustumCulled = false;
    to.add(mesh);
    return mesh;
  };
  root.add(head);
  add(root, body);
  add(head, hair);
  const prize = add(head, glasses);

  const mouth = { opening: { value: 0 }, smile: { value: 0 }, level: { value: 0 }, full: { value: 0 }, gold: { value: goldColor } };
  add(head, skull, paint('SKULL', mouth));

  const lidColor = new Vector3();
  const eyes = [-1, 1].map((side) => {
    const values = {
      lidColor: { value: lidColor }, gaze: { value: new Vector2() }, lid: { value: 0 }, lidTilt: { value: character.face.lidTilt },
      side: { value: side }, curve: { value: 0 }, dizzy: { value: 0 },
    };
    const mesh = add(head, eyeball, paint('EYE', values));
    mesh.position.set(side * EYE.x, EYE.y, EYE.z);
    return { ...values, mesh };
  });
  const covered = character.hair === 'hat' || character.hair === 'cap';
  const brows = covered ? [] : [-1, 1].map((side) => ({ side, mesh: add(head, eyebrow) }));

  const radius = SLEEVES[character.sleeves];
  const cloth: Material = character.outfit === 'floral' ? 'floral' : 'cloth';
  const arms = [-1, 1].map((side) => ({
    side,
    shoulder: new Vector3(side * SHOULDER.x, SHOULDER.y, SHOULDER.z),
    upper: [add(root, upperArm), ...(radius ? [add(root, own(stick(cloth, radius + 0.008, radius - 0.007)))] : [])],
    fore: add(root, forearm),
    sleeve: character.sleeves === 'long' || character.sleeves === 'thick' ? add(root, own(stick(cloth, radius - 0.007, radius - 0.007 + (character.outfit === 'disco' ? 0.05 : 0)))) : null,
    cuff: character.sleeves === 'thick' ? add(root, own(stick('trim', 0.2, 0.2, 0.06))) : null,
    hand: add(root, hand),
  }));

  const basis = new Matrix4();
  const moveArm = ({ side, shoulder, upper, fore, sleeve, cuff, hand }: (typeof arms)[number], elbow: Vector3, wrist: Vector3) => {
    for (const mesh of upper) lay(mesh, shoulder, elbow);
    lay(fore, elbow, wrist);
    if (sleeve) lay(sleeve, elbow, elbow.clone().lerp(wrist, character.sleeves === 'thick' ? 0.6 : 0.66));
    if (cuff) lay(cuff, elbow.clone().lerp(wrist, 0.68), elbow.clone().lerp(wrist, 0.76), 0.06);
    const along = wrist.clone().sub(elbow).normalize();
    const across = along.clone().cross(FRONT).normalize().multiplyScalar(-side);
    hand.position.copy(wrist);
    hand.quaternion.setFromRotationMatrix(basis.makeBasis(across, along, across.clone().cross(along)));
  };

  return {
    root,
    move(look, { energy, full, floor }) {
      root.position.y = floor + look.hop;
      root.rotation.z = -look.lean;
      root.scale.set(1 / Math.sqrt(look.stretch), look.stretch, 1 / Math.sqrt(look.stretch));
      head.rotation.set(look.head[0], look.head[1], look.head[2]);
      mouth.opening.value = look.open;
      mouth.smile.value = look.smile;
      mouth.full.value = full ? 1 : 0;
      mouth.level.value = root.position.y + HEAD_HEIGHT - 1.02 + 2.04 * energy;
      const color = full ? goldColor : skinColor;
      skin.set(color.x, color.y, color.z, ROUGHNESS.skin);
      lidColor.copy(color).multiplyScalar(0.62);
      // The glasses lie so close to the face that the eyes would come out through them
      const hidden = look.glasses > 0.8;
      eyes.forEach((eye, i) => {
        eye.mesh.visible = !hidden;
        eye.lid.value = look.lids[i];
        eye.gaze.value.set(look.gaze[0], look.gaze[1]);
        eye.curve.value = look.closed;
        eye.dizzy.value = look.dizzy;
      });
      for (const { side, mesh } of brows) {
        mesh.visible = !hidden;
        const height = look.brows[side < 0 ? 0 : 1];
        // From the nose outwards
        lay(mesh, new Vector3(side * 0.2, height + look.worry * 0.3, 0.86), new Vector3(side * 0.52, height + 0.03 - look.worry * 0.2, 0.7), 0.33);
      }
      prize.visible = look.glasses > 0.02;
      prize.scale.setScalar(0.6 + 0.4 * look.glasses);
      prize.position.y = (1 - look.glasses) * 0.9;
      arms.forEach((arm, i) => {
        const at = i * 6;
        moveArm(arm, new Vector3(look.arms[at], look.arms[at + 1], look.arms[at + 2]), new Vector3(look.arms[at + 3], look.arms[at + 4], look.arms[at + 5]));
      });
    },
    /** The downloaded meshes stay for the next time. */
    dispose: () => owned.forEach((resource) => resource.dispose()),
  };
}
