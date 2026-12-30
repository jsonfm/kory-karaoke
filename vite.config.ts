import solid from 'vite-plugin-solid';
import { defineConfig } from 'vitest/config';
import { localNetwork } from './scripts/localNetwork.ts';

export default defineConfig({
  // Relative paths: GitHub Pages publishes under /repo-name/
  base: './',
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
