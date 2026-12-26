/** Specs that load the built extension themselves: no dev server. */
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './specs',
  testMatch: ['profiles-extension.spec.js', 'memory-extension.spec.js', 'flows-extension.spec.js'],
  timeout: 90_000,
  outputDir: 'results/extension',
  workers: 1,
  reporter: 'list',
});
