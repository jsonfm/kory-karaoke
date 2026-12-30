import { createEffect, onCleanup, onMount } from 'solid-js';
import { PALETTE_SIZE, songPalette, type Color } from './palette';
import type { Song } from '../game/songs';
import { createProgram } from './webgl';

// Drawn tiny and stretched by the browser: the blur comes for free, without CSS filters
const WIDTH = 192;
const HEIGHT = 108;
const FRAME_MS = 1000 / 30;
const BLEND = 0.045;

const VERTEX = `
attribute vec2 corner;
varying vec2 uv;
void main() {
  uv = corner * 0.5 + 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform float time;
uniform vec3 colors[${PALETTE_SIZE}];
void main() {
  vec2 p = uv + 0.10 * vec2(sin(uv.y * 5.0 + time * 0.31), cos(uv.x * 4.0 - time * 0.27));
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < ${PALETTE_SIZE}; i++) {
    float k = float(i);
    vec2 center = 0.5 + 0.46 * vec2(sin(time * (0.13 + k * 0.035) + k * 1.9), cos(time * (0.11 + k * 0.045) + k * 2.7));
    float d = distance(p, center);
    float weight = 1.0 / (0.006 + d * d * d * d);
    sum += colors[i] * weight;
    total += weight;
  }
  vec3 color = sum / total;
  color = max(vec3(0.0), mix(vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), color, 1.35));
  color *= 1.0 - 0.25 * smoothstep(0.35, 0.95, distance(uv, vec2(0.5)));
  gl_FragColor = vec4(color, 1.0);
}`;

export default function Backdrop(props: { song: Song | null; still?: boolean }) {
  let canvas!: HTMLCanvasElement;
  let current: Color[] | undefined;
  let target: Color[] | undefined;

  createEffect(() => {
    const song = props.song;
    songPalette(song).then((colors) => {
      if (song !== props.song) return;
      target = colors;
      current = current ?? colors;
    });
  });

  onMount(() => {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
    if (!gl) return;
    const program = createProgram(gl, VERTEX, FRAGMENT);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const timeUniform = gl.getUniformLocation(program, 'time');
    const colorsUniform = gl.getUniformLocation(program, 'colors');

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let request = 0;
    let last = 0;
    let time = 12;
    let settled = false;
    let drawn: Color[] | undefined;
    const draw = (now: number) => {
      request = requestAnimationFrame(draw);
      if (now - last < FRAME_MS || !current || !target) return;
      last = now;
      const still = props.still || reduced.matches;
      if (!still) time = now / 1000;
      else if (settled && drawn === target) return;
      current = current.map((color, i) =>
        color.map((value, channel) => value + (target![i][channel] - value) * BLEND),
      ) as Color[];
      gl.uniform1f(timeUniform, time);
      gl.uniform3fv(colorsUniform, current.reduce<number[]>((all, color) => all.concat(color), []));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      drawn = target;
      settled = current.every((color, i) => color.every((value, channel) => Math.abs(value - target![i][channel]) < 0.002));
    };
    request = requestAnimationFrame(draw);
    onCleanup(() => {
      cancelAnimationFrame(request);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    });
  });

  return <canvas ref={canvas} class="backdrop" width={WIDTH} height={HEIGHT} aria-hidden="true" />;
}
