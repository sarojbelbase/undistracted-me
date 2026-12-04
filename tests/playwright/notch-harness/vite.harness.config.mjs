/**
 * Standalone Vite build for the notch strip renderer harness.
 *
 * The renderer (app/content/notchView.js) is dependency-free but imports
 * `./notchModel` without a `.js` extension, so it cannot be loaded by the
 * browser straight from the source tree. This build resolves that import and
 * emits a single self-contained page under `tests/playwright/notch-harness/dist`
 * that `serve.mjs` then serves statically on port 4100.
 *
 * Kept separate from `vite.config.ts` so it never pulls in the crx plugin or
 * the preact aliases, which the renderer does not need.
 */

import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: HERE,
  base: './',
  logLevel: 'warn',
  build: {
    outDir: resolve(HERE, 'dist'),
    emptyOutDir: true,
    target: 'chrome120',
    minify: false,
    sourcemap: true,
    rollupOptions: {
      input: resolve(HERE, 'index.html'),
    },
  },
});
