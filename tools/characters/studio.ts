/** Runs in the browser that tools/characters/photos.ts opens. Every function returns a picture in base64. */
import {
  Color, CustomBlending, DirectionalLight, DoubleSide, FloatType, HalfFloatType, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NearestFilter, OneFactor, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, WebGLRenderer, WebGLRenderTarget, type MeshPhysicalMaterialParameters,
} from 'three';
import { act, CALM, type Moment } from '../../src/shared/band/acting';
import { BAND, KORY, type Character } from '../../src/shared/band/characters';
import { HEAD_HEIGHT, LIGHTS, SURFACES, TILE, type Light } from '../../src/shared/band/materials';
import { loadShared } from '../../src/shared/band/models';
import { createRig } from '../../src/shared/band/rig';
import { drawSurfaces } from './surfaces';

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) => canvas.toDataURL(type, quality).split(',')[1];
function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  return { canvas, context: canvas.getContext('2d')! };
}

const BALLS: Record<Light, MeshPhysicalMaterialParameters> = {
  matte: { color: '#fff', roughness: 1, specularIntensity: 0 },
  skin: { color: '#000', roughness: 0.42, sheen: 0.25, sheenColor: '#fff', sheenRoughness: 0.4 },
  leather: { color: '#000', roughness: 0.3, clearcoat: 0.3, clearcoatRoughness: 0.2 },
  metal: { color: '#fff', metalness: 1, roughness: 0.17 },
  hair: { color: '#000', roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.32 },
  gloss: { color: '#000', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 },
};
/** Panels around the stage: color, strength, place and size. */
const PANELS: [string, number, [number, number, number], [number, number]][] = [
  ['#fff1e0', 9, [-5, 6, 7], [5, 5]], ['#dfe8ff', 2.2, [6, 2, 6], [3, 7]], ['#3d8bff', 11, [8, 3, -5], [2.5, 9]], ['#ff3d9a', 9, [-8, 2, -5], [2.5, 9]],
  ['#fff6ea', 5, [0, 10, -1], [7, 3]], ['#ffe6cc', 1.5, [0, -4.5, 8.5], [9, 4]], ['#3a2450', 1, [0, -6, 0], [20, 20]],
];
const SAMPLES = 24;
/** The same numbers every time, evenly spread from 0 to 1. */
const spread = (index: number, base: number) => {
  let [part, value] = [1, 0];
  for (let i = index + 1; i; i = Math.floor(i / base)) value += (part /= base) * (i % base);
  return value;
};

/** How each material catches the stage lights, drawn on a ball. The first row of each tile is its bottom. */
function lights() {
  const renderer = new WebGLRenderer({ preserveDrawingBuffer: true });
  renderer.setSize(TILE, TILE);
  const scene = new Scene();
  const room = new Scene();
  room.background = new Color('#15101f');
  for (const [color, strength, place, size] of PANELS) {
    const panel = new Mesh(new PlaneGeometry(...size), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), side: DoubleSide }));
    panel.position.set(...place);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  }
  scene.environment = new PMREMGenerator(renderer).fromScene(room, 0, 0.1, 100, { size: 512 }).texture;
  scene.environmentIntensity = 0.85;
  const lamp = (color: string, strength: number, place: [number, number, number]) => {
    const light = new DirectionalLight(color, strength);
    light.position.set(...place);
    scene.add(light);
    return light;
  };
  const sun = lamp('#fff0dc', 3.2, [-4.2, 8, 7.5]);
  lamp('#ffe9e0', 0.7, [1.5, 1, 9]);
  lamp('#4f9dff', 3.6, [6, 3.5, -5]);
  lamp('#ff4fa3', 3.2, [-6, 3, -5]);
  const ball = new Mesh(new SphereGeometry(1, 96, 64));
  scene.add(ball);
  const camera = new PerspectiveCamera((2 * Math.atan(1 / 40) * 180) / Math.PI, 1, 0.5, 60);
  camera.position.z = 40;

  const nearest = { minFilter: NearestFilter, magFilter: NearestFilter } as const;
  const one = new WebGLRenderTarget(TILE, TILE, { ...nearest, type: HalfFloatType });
  const sum = new WebGLRenderTarget(TILE, TILE, { ...nearest, type: FloatType, depthBuffer: false });
  const vertexShader = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const collect = new ShaderMaterial({
    vertexShader, uniforms: { shot: { value: one.texture } }, depthTest: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor,
    fragmentShader: 'varying vec2 u; uniform sampler2D shot; void main() { gl_FragColor = vec4(min(texture2D(shot, u).rgb, vec3(9.0)), 1.0); }',
  });
  const develop = new ShaderMaterial({
    vertexShader, uniforms: { sum: { value: sum.texture } }, depthTest: false,
    fragmentShader: `varying vec2 u; uniform sampler2D sum; void main() {
      vec2 v = u - 0.5;
      vec3 x = texture2D(sum, u).rgb / ${SAMPLES}.0 * (1.0 - 0.35 * dot(v, v)) * 0.82;
      vec3 c = clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
      gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
    }`,
  });
  const screen = new Mesh(new PlaneGeometry(2, 2));
  screen.frustumCulled = false;
  const flat = new Scene().add(screen);

  const { canvas, context } = canvasOf(TILE, TILE * LIGHTS.length);
  LIGHTS.forEach((name, tile) => {
    ball.material = new MeshPhysicalMaterial(BALLS[name]);
    renderer.setRenderTarget(sum);
    renderer.setClearColor(0, 0);
    renderer.clear();
    for (let i = 0; i < SAMPLES; i++) {
      // A sun with some size, so its reflection has no hard edge
      const [reach, angle] = [0.9 * Math.sqrt(spread(i, 11)), spread(i, 13) * 2 * Math.PI];
      sun.position.set(-4.2 + reach * Math.cos(angle), 8 + reach * Math.sin(angle) * 0.6, 7.5 - reach * Math.cos(angle) * 0.5);
      camera.setViewOffset(TILE, TILE, spread(i, 2) - 0.5, spread(i, 3) - 0.5, TILE, TILE);
      renderer.autoClear = true;
      renderer.setRenderTarget(one);
      renderer.render(scene, camera);
      screen.material = collect;
      renderer.autoClear = false;
      renderer.setRenderTarget(sum);
      renderer.render(flat, camera);
    }
    screen.material = develop;
    renderer.setRenderTarget(null);
    renderer.render(flat, camera);
    context.setTransform(1, 0, 0, -1, 0, (tile + 1) * TILE);
    context.drawImage(renderer.domElement, 0, 0);
  });
  return encode(canvas, 'image/webp', 0.9);
}

function surfaces() {
  const { canvas, context } = canvasOf(TILE, TILE * SURFACES.length);
  const image = context.createImageData(canvas.width, canvas.height);
  drawSurfaces(image.data);
  context.putImageData(image, 0, 0);
  return encode(canvas, 'image/webp', 0.9);
}

type Shot = { character: Character; moment: Partial<Moment>; /** In the units of the singers. */ size: number; center: [number, number]; headOnly?: boolean; time?: number };
/** Drawn larger, for smooth edges. */
const OVERSIZE = 3;
let renderer: WebGLRenderer | undefined;

async function shoot({ character, moment, size, center, headOnly = false, time = 1 }: Shot, pixels: number) {
  renderer ??= new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(pixels * OVERSIZE, pixels * OVERSIZE);
  const rig = await createRig(character);
  const now = { ...CALM, ...moment };
  rig.move(act(character, now, time), { energy: now.energy, full: now.powered, floor: 0 });
  if (headOnly) {
    const { collar } = await loadShared();
    for (const part of rig.root.children) part.visible = !(part instanceof Mesh) || part.geometry === collar;
  }
  const distance = 14;
  const camera = new PerspectiveCamera((Math.atan(size / 2 / distance) * 360) / Math.PI, 1, 1, 40);
  camera.position.set(center[0], center[1], distance);
  renderer.render(new Scene().add(rig.root), camera);
  rig.dispose();
  const { canvas, context } = canvasOf(pixels, pixels);
  context.imageSmoothingQuality = 'high';
  context.drawImage(renderer.domElement, 0, 0, pixels, pixels);
  return canvas;
}

const characterNamed = (id: string) => BAND.find((character) => character.id === id)!;
const SINGING: Partial<Moment> = { singing: true, loud: 0.7 };

const whole = async (id: string) => encode(await shoot({ character: characterNamed(id), moment: SINGING, size: 4.9, center: [0, 2] }, 560), 'image/webp', 0.86);

async function faces(id: string) {
  const side = 256;
  const { canvas, context } = canvasOf(side * 3, side);
  const moments: Partial<Moment>[] = [{}, SINGING, { ...SINGING, powered: true, energy: 1 }];
  for (const [i, moment] of moments.entries()) {
    context.drawImage(await shoot({ character: characterNamed(id), moment, size: 3.5, center: [0, HEAD_HEIGHT + 0.2], headOnly: true }, side), i * side, 0);
  }
  return encode(canvas, 'image/webp', 0.86);
}

const leader = (pixels: number) => shoot({ character: KORY, moment: SINGING, size: 2.9, center: [0, HEAD_HEIGHT + 0.12], headOnly: true }, pixels);

/** The icon of the app: the leader in front of the grille of a microphone. */
async function icon() {
  const side = 360;
  const { canvas, context } = canvasOf(side, side);
  context.fillStyle = '#4b1f94';
  context.fillRect(0, 0, side, side);
  context.strokeStyle = '#421a84';
  context.lineWidth = 4;
  for (let x = -side; x < 2 * side; x += 45) for (const way of [-1, 1]) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x + way * side, side);
    context.stroke();
  }
  context.drawImage(await leader(side), 0, 0);
  return encode(canvas, 'image/png', 1);
}

/** The leader as the "o" of the logo. */
const logo = async () => encode(await leader(320), 'image/webp', 0.86);

Object.assign(window, { studio: { lights, surfaces, whole, faces, icon, logo, shoot: async (id: string, shot: Omit<Shot, 'character'>, pixels: number) => encode(await shoot({ ...shot, character: characterNamed(id) }, pixels), 'image/png', 1) } });
