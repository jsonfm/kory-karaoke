import type { Chart, Note, Phrase } from '../game/chart';
import { chorusMelody, isPowered, nearestOctave, type Performance } from '../game/scoring';
import { characterOf } from '../shared/band/characters';
import { facesOf } from '../shared/band/pictures';
import { GOLD, INK } from '../shared/Kory';
import { isComputer } from '../shared/names';

const WINDOW_MS = 5500;
const NOW_AT = 0.28;
const TRAIL_MS = 900;
const MIN_RANGE = 10;
/** Without a GPU for the canvas, the cost depends on its pixels. From the sofa, fewer look the same. */
const MAX_WIDTH = isComputer(navigator.userAgent) ? 1920 : 1280;
const SPARK_MS = 650;
const MAX_SPARKS = 160;
/** In note thicknesses. */
const FACE = 3.6;
/** Room for a voice at the top and bottom, in note thicknesses: half of its face. */
const EDGE = 1.7;
/** A breath or a big leap is not joined with a line. */
const MAX_TRAIL_GAP_MS = 150;
const MAX_TRAIL_LEAP = 5;

type Spark = { born: number; x: number; y: number; vx: number; vy: number; color: string };
type Voice = { color: string; performance: Performance };
/** Converts song time and pitch to canvas pixels for the current frame. */
type View = { time: number; thickness: number; xOf(moment: number): number; yOf(pitch: number): number };

/** Notes run towards the "now" line. Each voice is the head of its singer, which fills its stripe of the note and leaves a trail. */
export function createLane(canvas: HTMLCanvasElement, chart: Chart) {
  const context = canvas.getContext('2d')!;
  const pitches = chart.phrases.flatMap((phrase) => phrase.notes.map((note) => note.pitch));
  const middle = (Math.min(...pitches) + Math.max(...pitches)) / 2;
  const range = Math.max(MIN_RANGE, Math.max(...pitches) - Math.min(...pitches));

  let sparks: Spark[] = [];

  const resize = () => {
    const scale = Math.min(1, MAX_WIDTH / (canvas.clientWidth * devicePixelRatio)) * devicePixelRatio;
    canvas.width = canvas.clientWidth * scale;
    canvas.height = canvas.clientHeight * scale;
  };
  resize();
  window.addEventListener('resize', resize);

  const pill = (x: number, y: number, width: number, height: number) => {
    const radius = Math.min(height, width) / 2;
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  };

  const viewAt = (time: number): View => {
    const { width, height } = canvas;
    const thickness = height * 0.1;
    return {
      time,
      thickness,
      xOf: (moment) => width * NOW_AT + ((moment - time) * width) / WINDOW_MS,
      yOf(pitch) {
        const y = height / 2 - ((pitch - middle) / range) * (height - thickness * EDGE * 2);
        return Math.min(height - thickness * EDGE, Math.max(thickness * EDGE, y));
      },
    };
  };

  /** In a song without notes: the ones that score, for the voices to land on. */
  const drawGuides = ({ time, thickness, xOf, yOf }: View) => {
    context.fillStyle = GOLD;
    context.globalAlpha = 0.5;
    for (const { start, end, pitches } of chart.pitchBlocks ?? []) {
      if (end < time - WINDOW_MS || start > time + WINDOW_MS) continue;
      for (const pitch of pitches) context.fillRect(xOf(start), yOf(nearestOctave(pitch, 0)) - thickness * 0.07, xOf(end) - xOf(start), thickness * 0.14);
    }
    context.globalAlpha = 1;
  };

  const drawNote = ({ thickness, xOf, yOf }: View, note: Note, voices: Voice[]) => {
    const x = xOf(note.start);
    const y = yOf(note.pitch) - thickness / 2;
    const width = Math.max(thickness * 0.6, xOf(note.end) - x - 3);
    const golden = note.kind === 'golden' || note.kind === 'chorus';
    pill(x, y, width, thickness);
    context.fillStyle = INK;
    context.fill();

    if (voices.some(({ performance }) => performance.hits.has(note))) {
      const stripe = thickness / voices.length;
      context.save();
      context.clip();
      voices.forEach(({ color, performance }, i) => {
        context.fillStyle = color;
        for (const [from, to] of performance.hits.get(note) ?? []) context.fillRect(xOf(from), y + i * stripe, xOf(to) - xOf(from) + 1, stripe);
      });
      context.restore();
    }
    // Freestyle notes do not score, so they stay without an outline
    if (note.kind === 'freestyle') return;
    pill(x, y, width, thickness);
    context.lineWidth = thickness * (golden ? 0.2 : 0.12);
    context.strokeStyle = golden ? GOLD : '#fff';
    context.stroke();
  };

  /** In a song without notes: a dot where each singer started the line on time, and the melody they have to repeat. */
  const drawLine = ({ thickness, xOf, yOf }: View, phrase: Phrase, voices: Voice[]) => {
    voices.forEach(({ color, performance }, i) => {
      context.fillStyle = color;
      if (performance.entries.has(phrase)) {
        context.beginPath();
        context.arc(xOf(phrase.start), yOf(0) - thickness * (1 + i * 0.6), thickness * 0.25, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 0.6;
      for (const { at, pitch } of chorusMelody(performance, phrase)) {
        context.fillRect(xOf(phrase.start + at), yOf(nearestOctave(pitch, 0)) - thickness * 0.14, thickness * 0.28, thickness * 0.28);
      }
      context.globalAlpha = 1;
    });
  };

  const faces = new Map<string, HTMLImageElement>();
  /** The head of the singer, centered: quiet, singing or with its power. */
  const drawFace = (x: number, y: number, size: number, color: string, face: 0 | 1 | 2) => {
    let image = faces.get(color);
    if (!image) {
      image = new Image();
      image.src = facesOf(characterOf(color));
      faces.set(color, image);
    }
    const side = image.height;
    if (side) context.drawImage(image, face * side, 0, side, side, x - size / 2, y - size / 2, size, size);
  };

  const drawVoice = ({ time, thickness, xOf, yOf }: View, { color, performance }: Voice, now: number) => {
    const trail = performance.trace.filter((point) => point.time > time - TRAIL_MS);
    const last = trail[trail.length - 1];
    if (!last) return;
    const fadeAt = (moment: number) => Math.max(0, 1 - (time - moment) / TRAIL_MS);

    context.strokeStyle = color;
    context.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const [from, to] = [trail[i - 1], trail[i]];
      if (to.time - from.time > MAX_TRAIL_GAP_MS || Math.abs(to.pitch - from.pitch) > MAX_TRAIL_LEAP) continue;
      context.lineWidth = thickness * 0.4 * fadeAt(to.time);
      context.beginPath();
      context.moveTo(xOf(from.time), yOf(from.pitch));
      context.lineTo(xOf(to.time), yOf(to.pitch));
      context.stroke();
    }

    const [x, y] = [xOf(last.time), yOf(last.pitch)];
    const fade = fadeAt(last.time);
    const powered = isPowered(performance, time);
    if (last.hit && fade > 0.6) {
      for (let i = 0; i < (powered ? 4 : 1); i++) {
        sparks.push({
          born: now,
          x,
          y,
          vx: -Math.random() * thickness * 5,
          vy: (Math.random() - 0.5) * thickness * 7,
          color: powered && i % 2 ? GOLD : color,
        });
      }
    }
    context.globalAlpha = fade;
    if (last.hit) {
      context.strokeStyle = powered ? GOLD : color;
      context.lineWidth = thickness * 0.12;
      context.beginPath();
      context.arc(x, y, thickness * 1.6, 0, Math.PI * 2);
      context.stroke();
    }
    drawFace(x, y, thickness * FACE, color, powered ? 2 : last.hit ? 1 : 0);
    context.globalAlpha = 1;
  };

  const drawSparks = (thickness: number, now: number) => {
    sparks = sparks.filter((spark) => now - spark.born < SPARK_MS).slice(-MAX_SPARKS);
    for (const spark of sparks) {
      const age = (now - spark.born) / SPARK_MS;
      const size = thickness * 0.16 * (1 - age);
      context.fillStyle = spark.color;
      context.beginPath();
      context.arc(spark.x + spark.vx * age, spark.y + spark.vy * age, size, 0, Math.PI * 2);
      context.fill();
    }
  };

  return {
    draw(time: number, voices: Voice[]) {
      const { width, height } = canvas;
      const now = performance.now();
      const view = viewAt(time);
      context.clearRect(0, 0, width, height);
      context.fillStyle = INK;
      context.fillRect(width * NOW_AT - view.thickness / 8, 0, view.thickness / 4, height);
      context.fillStyle = '#fff';
      context.fillRect(width * NOW_AT - view.thickness / 20, 0, view.thickness / 10, height);

      drawGuides(view);
      for (const phrase of chart.phrases) {
        if (view.xOf(phrase.end) < 0 || view.xOf(phrase.start) > width) continue;
        for (const note of phrase.notes) drawNote(view, note, voices);
        drawLine(view, phrase, voices);
      }
      drawSparks(view.thickness, now);
      for (const voice of voices) drawVoice(view, voice, now);
    },
    stop: () => window.removeEventListener('resize', resize),
  };
}
