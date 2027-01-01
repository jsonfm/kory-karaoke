import type { EffectsLevel } from '../shared/protocol';
import { createProgram } from '../shared/webgl';

const PARTICLES: Record<EffectsLevel, number> = { off: 0, medium: 60, high: 130 };
const MAX_PARTICLES = PARTICLES.high;

// The GPU computes the positions: the TV's CPU only sends the time
const VERTEX = `
attribute vec4 seed;
uniform float time;
varying vec3 color;
void main() {
  float life = fract(seed.x + time * (0.04 + seed.y * 0.10));
  float x = seed.z * 2.0 - 1.0 + sin(time * (0.4 + seed.w) + seed.x * 6.28) * 0.12;
  gl_Position = vec4(x, life * 2.3 - 1.15, 0.0, 1.0);
  gl_PointSize = 8.0 + seed.w * 20.0;
  color = seed.y < 0.25 ? vec3(1.0, 0.36, 0.45)
    : seed.y < 0.5 ? vec3(1.0, 0.82, 0.25)
    : seed.y < 0.75 ? vec3(0.26, 0.83, 1.0)
    : vec3(0.44, 0.89, 0.49);
}`;

const FRAGMENT = `
precision mediump float;
varying vec3 color;
void main() {
  float distance = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(color, 1.0) * (1.0 - smoothstep(0.88, 1.0, distance));
}`;

export type FrameStats = { fps: number; worstFrameMs: number };

export type Effects = {
  /** Empty without WebGL. */
  gpu: string;
  setLevel(level: EffectsLevel): void;
  /** Covers the time since the last call, then starts over. */
  takeStats(): FrameStats;
  stop(): void;
};

function gpuName(gl: WebGLRenderingContext) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

export function startEffects(canvas: HTMLCanvasElement): Effects {
  canvas.width = 1280;
  canvas.height = 720;
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false });

  let timeUniform: WebGLUniformLocation | null = null;
  if (gl) {
    const program = createProgram(gl, VERTEX, FRAGMENT);
    const seeds = Float32Array.from({ length: MAX_PARTICLES * 4 }, Math.random);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    const seed = gl.getAttribLocation(program, 'seed');
    gl.enableVertexAttribArray(seed);
    gl.vertexAttribPointer(seed, 4, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    timeUniform = gl.getUniformLocation(program, 'time');
  }

  let count = PARTICLES.off;
  let frames = 0;
  let worst = 0;
  let last = performance.now();
  let measuredFrom = last;
  let request = 0;

  const draw = (now: number) => {
    request = requestAnimationFrame(draw);
    frames++;
    worst = Math.max(worst, now - last);
    last = now;
    if (!gl || !count) return;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(timeUniform, now / 1000);
    gl.drawArrays(gl.POINTS, 0, count);
  };
  request = requestAnimationFrame(draw);

  return {
    gpu: gl ? gpuName(gl) : '',
    setLevel(level) {
      count = PARTICLES[level];
      // An empty layer would still be blended over the video on every frame
      canvas.style.display = count ? '' : 'none';
    },
    takeStats() {
      const now = performance.now();
      const stats = {
        fps: Math.round((frames * 1000) / (now - measuredFrom)),
        worstFrameMs: Math.round(worst),
      };
      frames = 0;
      worst = 0;
      measuredFrom = now;
      return stats;
    },
    stop: () => cancelAnimationFrame(request),
  };
}
