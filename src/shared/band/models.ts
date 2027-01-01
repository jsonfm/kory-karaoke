import { BufferAttribute, BufferGeometry, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';
import { PARTS, SHARED_PARTS, TILE } from './materials';
import { tilesOf } from './pictures';

const FILES = import.meta.glob<string>('./models/*.bin', { query: '?url', import: 'default', eager: true });

/** Each thing is downloaded once, and again if it failed. */
function once<T>(load: (name: string) => Promise<T>) {
  const downloads = new Map<string, Promise<T>>();
  return (name: string) => {
    const download = downloads.get(name) ?? load(name);
    downloads.set(name, download);
    download.catch(() => downloads.delete(name));
    return download;
  };
}

/** The meshes of a file from tools/characters/build.ts. */
const loadFile = once(async (name) => {
  const response = await fetch(FILES[`./models/${name}.bin`]);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  const file = await response.arrayBuffer();
  const count = name === 'shared' ? SHARED_PARTS.length : PARTS.length;
  const sizes = new Uint32Array(file, 0, count * 2);
  let at = sizes.byteLength;
  const take = (View: Int16ArrayConstructor | Int8ArrayConstructor | Uint8ArrayConstructor | Uint16ArrayConstructor, length: number) => {
    const view = new View(file, at, length);
    at += view.byteLength;
    return view;
  };
  return Array.from({ length: count }, (_, i) => {
    const [points, corners] = [sizes[i * 2], sizes[i * 2 + 1]];
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(take(Int16Array, points * 4), 4));
    geometry.setAttribute('uv', new BufferAttribute(take(Int16Array, points * 2), 2));
    geometry.setAttribute('normal', new BufferAttribute(take(Int8Array, points * 4), 4, true));
    geometry.setAttribute('color', new BufferAttribute(take(Uint8Array, points * 4), 4));
    geometry.setAttribute('kind', new BufferAttribute(take(Uint8Array, points * 4), 4));
    geometry.setIndex(new BufferAttribute(take(Uint16Array, Math.ceil(corners / 2) * 2), 1));
    return geometry;
  });
});

const named = <T extends string>(names: readonly T[], geometries: BufferGeometry[]) => Object.fromEntries(names.map((name, i) => [name, geometries[i]])) as Record<T, BufferGeometry>;
export const loadSinger = async (id: string) => named(PARTS, await loadFile(id));
export const loadShared = async () => named(SHARED_PARTS, await loadFile('shared'));

/** A picture with tiles from top to bottom, for the GPU. */
export const loadTiles = once(async (name) => {
  const image = new Image();
  image.src = tilesOf(name as 'lights' | 'surfaces');
  // `decode` does not exist in the oldest browsers
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
  });
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [image.width, image.height];
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  const texture = new DataArrayTexture(context.getImageData(0, 0, image.width, image.height).data, TILE, TILE, image.height / TILE);
  texture.colorSpace = name === 'lights' ? SRGBColorSpace : NoColorSpace;
  if (name === 'surfaces') texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
});
