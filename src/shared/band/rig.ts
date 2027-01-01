import { Color, GLSL3, Group, Mesh, Quaternion, RawShaderMaterial, Vector2, Vector3, type BufferGeometry } from 'three';
import type { Look } from './acting';
import type { Character } from './characters';
import { BROW_HEIGHT, EYE, HEAD_HEIGHT } from './materials';
import { loadShared, loadSinger, loadTiles } from './models';
import { SOLID_FRAGMENT, SOLID_VERTEX } from './shaders';

const SHOULDER = new Vector3(0.42, 1.2, 0.05);
/** Of the power. Darker than the yellow skin. */
const GOLD = '#ffae1a';
const SIDES = [-1, 1];

const linear = (color: Color | string) => {
  const { r, g, b } = new Color(color);
  return new Vector3(r, g, b);
};

export type Rig = { root: Group; move(look: Look, place: { energy: number; full: boolean; floor: number }): void; dispose(): void };

export async function createRig({ id, skin, eyes: { colors, size } }: Character): Promise<Rig> {
  const [parts, shared, lights, surfaces] = await Promise.all([loadSinger(id), loadShared(), loadTiles('lights'), loadTiles('surfaces')]);

  const materials: RawShaderMaterial[] = [];
  const full = { value: 0 };
  const common = { lights: { value: lights }, surfaces: { value: surfaces }, gold: { value: linear(GOLD) }, full };
  const paint = (part: 'BODY' | 'ARM' | 'SKULL' | 'EYE', uniforms: Record<string, { value: unknown }> = {}) => {
    const material = new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: SOLID_VERTEX, fragmentShader: SOLID_FRAGMENT, defines: { [part]: 1 }, uniforms: { ...common, ...uniforms },
    });
    materials.push(material);
    return material;
  };
  const solid = paint('BODY');

  const root = new Group();
  const head = new Group();
  head.position.y = HEAD_HEIGHT;
  head.rotation.order = 'YXZ';
  root.add(head);
  const add = (to: Group, geometry: BufferGeometry, material = solid) => {
    const mesh = new Mesh(geometry, material);
    // Their points are not in the units that three.js would measure
    mesh.frustumCulled = false;
    to.add(mesh);
    return mesh;
  };
  add(root, parts.body);
  add(root, shared.collar);
  add(head, parts.hair);
  const prize = add(head, shared.glasses);

  const mouth = { opening: { value: 0 }, smile: { value: 0 }, level: { value: 0 }, blush: { value: linear(new Color(skin).lerp(new Color('#ff2f5e'), 0.55)) } };
  add(head, parts.skull, paint('SKULL', mouth));

  const iris = { rim: { value: linear(colors[0]) }, core: { value: linear(colors[1]) }, lidColor: { value: linear(skin).multiplyScalar(0.7) } };
  const eyes = SIDES.map((side) => {
    const values = { gaze: { value: new Vector2() }, lid: { value: 0 }, dizzy: { value: 0 }, shut: { value: 0 }, side: { value: side } };
    const ball = add(head, shared.eye, paint('EYE', { ...iris, ...values }));
    const lid = add(head, side < 0 ? parts.leftLid : parts.rightLid);
    for (const mesh of [ball, lid]) mesh.position.set(side * EYE.x, EYE.y, EYE.z);
    ball.scale.setScalar(size);
    return { ...values, ball, lidMesh: lid };
  });

  const raise = new Quaternion();
  const brows = SIDES.map((side) => ({
    side,
    mesh: add(head, side < 0 ? parts.leftBrow : parts.rightBrow),
    /** From the center of the head to the middle of the brow. It turns around this line without leaving the skin. */
    middle: new Vector3(side * 0.34, BROW_HEIGHT + 0.04, 0.7).normalize(),
  }));

  const arms = SIDES.map((side) => {
    const joints = { shoulder: { value: new Vector3(side * SHOULDER.x, SHOULDER.y, SHOULDER.z) }, elbow: { value: new Vector3() }, wrist: { value: new Vector3() } };
    add(root, side < 0 ? parts.leftArm : parts.rightArm, paint('ARM', joints));
    return joints;
  });

  return {
    root,
    move(look, { energy, full: powered, floor }) {
      root.position.y = floor + look.hop;
      root.rotation.z = -look.lean;
      root.scale.set(1 / Math.sqrt(look.stretch), look.stretch, 1 / Math.sqrt(look.stretch));
      head.rotation.set(look.head[0], look.head[1], look.head[2]);
      full.value = powered ? 1 : 0;
      mouth.opening.value = look.open;
      mouth.smile.value = look.smile;
      mouth.level.value = root.position.y + HEAD_HEIGHT - 1.02 + 2.04 * energy;
      // The glasses lie so close to the face that the eyes would come out through them
      const hidden = look.glasses > 0.8;
      eyes.forEach((eye, i) => {
        const open = look.lids[i];
        const closed = open < -0.9;
        const smiling = closed && look.closed < 0;
        eye.ball.visible = !hidden;
        eye.lidMesh.visible = !hidden && !smiling;
        eye.lidMesh.rotation.x = -open * (open < 0 ? 0.42 : 1.02);
        eye.lid.value = open;
        eye.shut.value = smiling ? 2 : closed ? 1 : 0;
        eye.gaze.value.set(look.gaze[0], look.gaze[1]);
        eye.dizzy.value = look.dizzy;
      });
      brows.forEach(({ side, mesh, middle }, i) => {
        mesh.visible = !hidden;
        raise.setFromAxisAngle(new Vector3(1, 0, 0), Math.asin(BROW_HEIGHT) - Math.asin(Math.min(0.85, look.brows[i] + look.worry * 0.05)));
        mesh.quaternion.setFromAxisAngle(middle, -side * look.worry * 1.1).premultiply(raise);
      });
      prize.visible = look.glasses > 0.02;
      prize.scale.setScalar(0.6 + 0.4 * look.glasses);
      prize.position.y = (1 - look.glasses) * 0.9;
      arms.forEach(({ elbow, wrist }, i) => {
        elbow.value.fromArray(look.arms, i * 6);
        wrist.value.fromArray(look.arms, i * 6 + 3);
      });
    },
    /** The downloaded meshes stay for the next time. */
    dispose: () => materials.forEach((material) => material.dispose()),
  };
}
