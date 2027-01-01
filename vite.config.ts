import { execSync } from 'node:child_process';
import solid from 'vite-plugin-solid';
import { defineConfig } from 'vitest/config';
import app from './package.json' with { type: 'json' };
import { localNetwork } from './scripts/localNetwork.ts';

/** Every push to main is published, so the commit tells apart two builds of the same version. */
const commit = execSync('git rev-parse --short HEAD').toString().trim();

export default defineConfig({
  // Relative paths: GitHub Pages publishes under /repo-name/
  base: './',
  define: { __VERSION__: JSON.stringify(`${app.version} (${commit})`) },
  plugins: [solid(), localNetwork()],
  server: { allowedHosts: ['.local'] },
  preview: { allowedHosts: ['.local'] },
  test: { environment: 'node' },
  build: {
    // TV browsers usually stay on the Chromium from the year they came out
    target: ['chrome68', 'safari13'],
    cssTarget: ['chrome68', 'safari13'],
  },
});
