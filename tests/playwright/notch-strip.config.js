/**
 * Playwright config for the Notch strip content-script renderer spec.
 *
 * Runs the notch specs (strip, perf, extension) against a dedicated static harness served on
 * port 4100 (never the port 3000 dev server the other specs use). The harness is
 * built and served by `notch-harness/serve.mjs`, which bundles the
 * dependency-free renderer with a one-off Vite build.
 *
 * This config lives under `tests/playwright/`, so the paths below are relative
 * to that directory (Playwright resolves testDir, outputDir and the webServer
 * command cwd from the config file's directory).
 */

import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './specs',
  testMatch: /notch-(strip|perf|extension)\.spec\.js/,
  timeout: 20000,
  expect: { timeout: 6000 },
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  outputDir: 'results/notch',

  use: {
    baseURL: 'http://127.0.0.1:4100',
    trace: 'retain-on-failure',
    colorScheme: 'dark',
    viewport: { width: 1440, height: 900 },
  },

  projects: [
    // PW_CHROMIUM_PATH: a browser that is already there, as in the extension spec.
    {
      name: 'chromium',
      use: { browserName: 'chromium', launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH || undefined } },
    },
    // The renderer is the content script that runs on every page, so it is the
    // one surface worth exercising cross-browser (Firefox 128 is the AMO floor).
    { name: 'firefox', use: { browserName: 'firefox' } },
  ],

  webServer: {
    command: 'bun notch-harness/serve.mjs',
    url: 'http://127.0.0.1:4100',
    reuseExistingServer: false,
    timeout: 60000,
  },
});
