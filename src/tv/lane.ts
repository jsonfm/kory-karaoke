import type { Chart, Note } from '../game/chart';
import { isPowered, type Performance } from '../game/scoring';

const WINDOW_MS = 5500;
const NOW_AT = 0.28;
const TRAIL_MS = 900;
const MIN_RANGE = 10;
const MAX_WIDTH = 1920;
const SPARK_MS = 650;
const MAX_SPARKS = 160;
/** A breath or a big leap is not joined with a line. */
const MAX_TRAIL_GAP_MS = 150;
const MAX_TRAIL_LEAP = 5;
const GOLD = '#ffe08a';

type Spark = { born: number; x: number; y: number; vx: number; vy: number; color: string };
type Voice = { color: string; performance: Performance };
/** Converts song time and pitch to canvas pixels for the current frame. */
type View = { time: number; thickness: number; xOf(moment: number): number; yOf(pitch: number): number };

/** Notes run towards the "now" line. Each voice fills its stripe of the note and leaves a trail. */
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
        const y = height / 2 - ((pitch - middle) / range) * (height - thickness * 2.4);
        return Math.min(height - thickness / 2, Math.max(thickness / 2, y));
      },
    };
  };

  const drawNote = ({ thickness, xOf, yOf }: View, note: Note, voices: Voice[]) => {
    const x = xOf(note.start);
    const y = yOf(note.pitch) - thickness / 2;
    const width = Math.max(thickness * 0.6, xOf(note.end) - x - 3);
    const golden = note.kind === 'golden';
    pill(x, y, width, thickness);
    context.fillStyle = golden ? 'rgba(255, 190, 40, 0.5)' : `rgba(255, 255, 255, ${note.kind === 'freestyle' ? 0.16 : 0.42})`;
    context.fill();
    if (golden) {
      context.lineWidth = thickness * 0.09;
      context.strokeStyle = GOLD;
      context.stroke();
    }

    const stripe = thickness / voices.length;
    voices.forEach(({ color, performance }, i) => {
      const segments = performance.hits.get(note);
      if (!segments) return;
      context.fillStyle = color;
      context.save();
      pill(x, y, width, thickness);
      context.clip();
      for (const [from, to] of segments) context.fillRect(xOf(from), y + i * stripe, xOf(to) - xOf(from) + 1, stripe);
      context.restore();
    });
  };

  const drawVoice = ({ time, thickness, xOf, yOf }: View, { color, performance }: Voice, now: number) => {
    const trail = performance.trace.filter((point) => point.time > time - TRAIL_MS);
    const last = trail[trail.length - 1];
    if (!last) return;
    const fadeAt = (moment: number) => Math.max(0, 1 - (time - moment) / TRAIL_MS);

    context.strokeStyle = color;
    context.lineCap = 'round';
    context.lineWidth = thickness * 0.24;
    for (let i = 1; i < trail.length; i++) {
      const [from, to] = [trail[i - 1], trail[i]];
      if (to.time - from.time > MAX_TRAIL_GAP_MS || Math.abs(to.pitch - from.pitch) > MAX_TRAIL_LEAP) continue;
      context.globalAlpha = fadeAt(to.time);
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
    const dot = (radius: number, alpha: number, fill: string) => {
      context.globalAlpha = alpha * fade;
      context.fillStyle = fill;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    };
    if (powered) dot(thickness * 1.5, 0.25, GOLD);
    if (last.hit) dot(thickness * 0.95, 0.35, color);
    dot(thickness * 0.46, 1, color);
    dot(thickness * 0.2, 1, '#fff');
    context.globalAlpha = 1;
  };

  const drawSparks = (thickness: number, now: number) => {
    sparks = sparks.filter((spark) => now - spark.born < SPARK_MS).slice(-MAX_SPARKS);
    for (const spark of sparks) {
      const age = (now - spark.born) / SPARK_MS;
      const size = thickness * 0.16 * (1 - age);
      context.globalAlpha = 1 - age;
      context.fillStyle = spark.color;
      context.fillRect(spark.x + spark.vx * age - size / 2, spark.y + spark.vy * age - size / 2, size, size);
    }
    context.globalAlpha = 1;
  };

  return {
    draw(time: number, voices: Voice[]) {
      const { width, height } = canvas;
      const now = performance.now();
      const view = viewAt(time);
      context.clearRect(0, 0, width, height);
      context.fillStyle = 'rgba(255, 255, 255, 0.4)';
      context.fillRect(width * NOW_AT - 1, 0, 2, height);

      for (const phrase of chart.phrases) {
        if (view.xOf(phrase.end) < 0 || view.xOf(phrase.start) > width) continue;
        for (const note of phrase.notes) drawNote(view, note, voices);
      }
      for (const voice of voices) drawVoice(view, voice, now);
      drawSparks(view.thickness, now);
    },
    stop: () => window.removeEventListener('resize', resize),
  };
}
