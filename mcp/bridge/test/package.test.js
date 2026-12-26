// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = new URL('../src/', import.meta.url);
const read = (url) => readFileSync(url, 'utf8').replace(/\r\n/g, '\n');

describe('the published package', () => {
  // npm packs src/ and nothing above it, so an import that leaves it crashes on start.
  it('imports no file from outside src/', () => {
    const outside = readdirSync(fileURLToPath(src)).flatMap((file) =>
      [...read(new URL(file, src)).matchAll(/^(?:import|export)\b[^;]*?from\s+'(\.\.[^']*)'/gm)].map(
        (m) => `${file}: ${m[1]}`,
      ),
    );
    expect(outside).toEqual([]);
  });

  it('holds the same tool list as mcp/shared/tools.js', () => {
    const copy = read(new URL('tools.js', src));
    const original = read(new URL('../../shared/tools.js', import.meta.url));
    // Out of date? node mcp/bridge/scripts/sync-tools.mjs
    expect(copy.slice(copy.indexOf('\n') + 1)).toBe(original);
  });
});
