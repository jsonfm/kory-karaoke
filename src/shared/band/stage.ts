import { CircleGeometry, Color, GLSL3, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, RawShaderMaterial, Scene, Vector3, WebGLRenderer } from 'three';
import { measureFrame, motion, reducedMotion } from '../motion';
import { act, blinks, type Look, type Moment } from './acting';
import type { Character } from './characters';
import { HEAD_HEIGHT } from './materials';
import { createRig, type Rig } from './rig';
import { RINGS, RINGS_FRAGMENT, RINGS_VERTEX } from './shaders';

/** Soft edges cost the most: without a graphics card, two thirds of the time. Simpler materials saved less than a tenth, so every level has the same ones. */
const DETAIL = {
  high: { density: 2, frameMs: 0, rings: true, softEdges: true },
  medium: { density: 1.5, frameMs: 1000 / 30, rings: true, softEdges: true },
  low: { density: 1, frameMs: 1000 / 30, rings: false, softEdges: false },
};
/** The pictures take over as soon as their level arrives, so what is drawn until then does not matter. */
const detailNow = () => {
  const level = motion();
  return DETAIL[level === 'pictures' ? 'low' : level];
};
const FRAME_SLACK_MS = 5;
/** Far away, so the singers at the sides are seen from the front. */
const MIN_DISTANCE = 14;
const ENTER_SECONDS = 0.5;

export type Actor = {
  /** Who it is, to follow it when the others change. */
  key: string;
  character: Character;
  live(now: number): Moment;
  /** Changes its pose but does not sway, for phones that are slow or get hot. */
  still?: boolean;
  /** Steps to the right and back from the first place, instead of having its own. */
  spot?: [number, number];
};

/** In units of the singers, which are a bit over 4 tall. */
export type Framing = {
  columns: number;
  rows: number;
  /** Places left empty at each side, for the arms of the first and the last. */
  sides?: number;
  /** What must fit in each place, from `bottom` up. */
  width: number;
  height: number;
  bottom: number;
  /** Share of each place that stays free under the feet. */
  floor: number;
};

export type Show = {
  actors(): Actor[];
  framing(): Framing;
  /** The latest sounds of the first singer, from 0 to 1, and negative when they are not notes. */
  rings?(now: number): { heard: number[]; glide: number; color: string };
  /** This device cannot draw them, or did not get their models: show something else. */
  onFail(): void;
};

const ease = (from: number, to: number, speed: number, seconds: number) => from + (to - from) * (1 - Math.exp(-speed * seconds));
const SPEED: Partial<Record<keyof Look, number>> = { open: 22, lids: 24, gaze: 9, head: 11, arms: 9, stretch: 20, glasses: 10 };
/** These change their sign, so the steps between them mean nothing. */
const SUDDEN: (keyof Look)[] = ['hop', 'dizzy', 'closed'];

function follow(current: Look, next: Look, seconds: number): Look {
  const entries = (Object.keys(next) as (keyof Look)[]).map((key) => {
    const [from, to] = [current[key], next[key]];
    if (SUDDEN.includes(key)) return [key, to];
    const speed = SPEED[key] ?? 8;
    if (Array.isArray(to)) return [key, to.map((value, i) => ease((from as number[])[i], value, speed, seconds))];
    return [key, ease(from as number, to, speed, seconds)];
  });
  return Object.fromEntries(entries) as Look;
}

type Player = { rig: Rig | null; shadow: Mesh; look: Look | null; gold: number; entered: number; at: Vector3 | null };

function createStage(softEdges: boolean) {
  const canvas = document.createElement('canvas');
  canvas.className = 'band-canvas';
  const renderer = new WebGLRenderer({ canvas, antialias: softEdges, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(20, 1, 1, 200);

  const heard = new Float32Array(RINGS);
  const ringValues = { heard: { value: heard }, glide: { value: 0 }, color: { value: new Vector3() } };
  const rings = new Mesh(
    new PlaneGeometry(14, 14),
    new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: RINGS_VERTEX, fragmentShader: RINGS_FRAGMENT, uniforms: ringValues, transparent: true, premultipliedAlpha: true, depthWrite: false }),
  );
  rings.renderOrder = -1;
  scene.add(rings);
  const disc = new CircleGeometry(1, 40);
  const shade = new MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false });

  const players = new Map<string, Player>();
  let host: HTMLElement | null = null;
  let show: (Show & { onEdgesChange(): void }) | null = null;
  let request = 0;
  let last = 0;
  let size = '';
  /** The singers were already there, so they do not come in again. */
  let onStage = false;

  const join = (key: string, character: Character) => {
    const shadow = new Mesh(disc, shade);
    shadow.visible = false;
    scene.add(shadow);
    const player: Player = { rig: null, shadow, look: null, gold: 0, entered: onStage ? 1 : 0, at: null };
    players.set(key, player);
    void createRig(character).then((rig) => {
      if (players.get(key) !== player) return;
      player.rig = rig;
      scene.add(rig.root);
    }, () => show?.onFail());
    return player;
  };
  const leave = (key: string) => {
    const player = players.get(key)!;
    players.delete(key);
    scene.remove(player.shadow);
    if (!player.rig) return;
    scene.remove(player.rig.root);
    player.rig.dispose();
  };

  /** Returns where the feet of each place are. */
  const fit = (width: number, height: number) => {
    const { columns, rows, sides = 0, width: wide, height: tall, bottom, floor } = show!.framing();
    const [cellWidth, cellHeight] = [width / (columns + 2 * sides), height / rows];
    const scale = Math.max(wide / cellWidth, tall / (cellHeight * (1 - floor)));
    const [across, high] = [width * scale, height * scale];
    const distance = Math.max(MIN_DISTANCE, across * 1.5);
    camera.fov = (Math.atan(high / 2 / distance) * 360) / Math.PI;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const middle = high / 2;
    camera.position.set(0, middle, distance);
    return (index: number): [number, number] => [
      ((index % columns) + 0.5 - columns / 2) * cellWidth * scale,
      (rows - 1 - Math.floor(index / columns)) * cellHeight * scale + cellHeight * scale * floor - bottom,
    ];
  };

  const draw = (now: number) => {
    request = requestAnimationFrame(draw);
    // Loading the models stops any device for a moment, which says nothing about how fast it draws them
    if (Array.from(players.values()).every(({ entered }) => entered === 1)) measureFrame(now);
    const detail = detailNow();
    // Only a new context can have other edges
    if (detail.softEdges !== softEdges) return show!.onEdgesChange();
    const [width, height] = [host!.clientWidth, host!.clientHeight];
    if (now - last < detail.frameMs - FRAME_SLACK_MS || !width || !height) return;
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    const density = Math.min(detail.density, devicePixelRatio);
    if (size !== (size = `${width} ${height} ${density}`)) {
      renderer.setPixelRatio(density);
      renderer.setSize(width, height, false);
    }

    const place = fit(width, height);
    const actors = show!.actors();
    for (const key of players.keys()) if (!actors.some((actor) => actor.key === key)) leave(key);
    actors.forEach((actor, index) => {
      const player = players.get(actor.key) ?? join(actor.key, actor.character);
      const { rig, shadow } = player;
      if (!rig) return;
      const moment = actor.live(now);
      const time = reducedMotion || actor.still ? 0 : now / 1000;
      const look = act(actor.character, moment, time);
      if (!moment.asleep && !moment.pose && time && blinks(time, index)) look.lids = [-1.02, -1.02];
      player.look = player.look && !reducedMotion ? follow(player.look, look, seconds) : look;
      player.gold = player.look ? ease(player.gold, moment.energy, 5, seconds) : moment.energy;
      player.entered = reducedMotion ? 1 : Math.min(1, player.entered + seconds / ENTER_SECONDS);

      const [x, y] = place(actor.spot ? 0 : index);
      const [right, back] = actor.spot ?? [0, 0];
      const target = new Vector3(x + right, y, -back);
      player.at = player.at ? player.at.lerp(target, 1 - Math.exp(-7 * seconds)) : target;
      rig.move(player.look, { energy: player.gold, full: moment.powered || player.gold > 0.98, floor: player.at.y });
      // Comes in with a small jump
      const entering = 1 - (1 - player.entered) ** 3 + 0.25 * Math.sin(player.entered * Math.PI) * (1 - player.entered);
      rig.root.scale.multiplyScalar(0.4 + 0.6 * entering);
      rig.root.position.x = player.at.x;
      rig.root.position.z = player.at.z;
      const reach = (1.05 - 0.5 * player.look.hop) * entering;
      shadow.visible = true;
      shadow.position.set(player.at.x, player.at.y, player.at.z - 0.5);
      shadow.scale.set(reach, reach * 0.12, 1);
      shadow.renderOrder = -2;
    });

    onStage = false;

    const sound = detail.rings && !reducedMotion ? show!.rings?.(now) : undefined;
    const singer = actors[0] && players.get(actors[0].key);
    rings.visible = Boolean(sound && singer?.rig && sound.heard.some(Boolean));
    if (sound && singer?.rig) {
      heard.set(sound.heard.slice(0, RINGS));
      ringValues.glide.value = sound.glide;
      const { r, g, b } = new Color().setStyle(sound.color, '');
      ringValues.color.value.set(r, g, b);
      rings.position.set(singer.at!.x, singer.at!.y + HEAD_HEIGHT + singer.look!.hop, -1);
    }
    renderer.render(scene, camera);
  };

  return {
    softEdges,
    start(nextHost: HTMLElement, nextShow: NonNullable<typeof show>, alreadyThere: boolean) {
      // Another screen may still be closing
      cancelAnimationFrame(request);
      for (const key of [...players.keys()]) leave(key);
      [host, show, onStage] = [nextHost, nextShow, alreadyThere];
      host.append(canvas);
      last = performance.now() - 50;
      request = requestAnimationFrame(draw);
      return () => {
        if (host !== nextHost) return;
        cancelAnimationFrame(request);
        canvas.remove();
      };
    },
    close() {
      cancelAnimationFrame(request);
      for (const key of [...players.keys()]) leave(key);
      canvas.remove();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

/** One for the whole page: every screen with singers borrows it, so no screen waits for a new context. */
let stage: ReturnType<typeof createStage> | undefined;

/** Puts the singers in `host` until the returned function is called. */
export function perform(host: HTMLElement, show: Show) {
  let stop: () => void;
  const begin = (alreadyThere: boolean) => {
    const { softEdges } = detailNow();
    if (stage?.softEdges !== softEdges) {
      stage?.close();
      stage = createStage(softEdges);
    }
    stop = stage.start(host, { ...show, onEdgesChange: () => begin(true) }, alreadyThere);
  };
  begin(false);
  return () => stop();
}
