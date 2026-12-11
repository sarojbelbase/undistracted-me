/**
 * The notch draws its icons from `app/icons/glyphs.js` (plain data) because the
 * content script cannot import the JSX registry. This guard keeps that file a
 * strict subset of the extension's dooicons: every shape must appear verbatim in
 * `app/icons/index.jsx` (or the focus-mode rain icon), so there is one icon set.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { GLYPHS } from '../../../app/icons/glyphs';

const registry = readFileSync('app/icons/index.jsx', 'utf8');
const rain = readFileSync('app/assets/svg/RainNoiseIcon.jsx', 'utf8');

const sourceFor = (name) => (name === 'RainNoise' ? rain : registry);

describe('notch glyphs', () => {
  it('has at least one shape per glyph', () => {
    for (const [name, shapes] of Object.entries(GLYPHS)) {
      expect(shapes.length, name).toBeGreaterThan(0);
    }
  });

  it('only contains registry components', () => {
    for (const name of Object.keys(GLYPHS)) {
      if (name === 'RainNoise') continue;
      expect(registry, name).toContain(`export const ${name} = /*#__PURE__*/ forwardRef(`);
    }
  });

  it('matches the registry path data exactly', () => {
    for (const [name, shapes] of Object.entries(GLYPHS)) {
      const src = sourceFor(name);
      for (const shape of shapes) {
        if (shape.d != null) {
          expect(src, `${name} path`).toContain(`d="${shape.d}"`);
        } else {
          const rect = `<rect x="${shape.x}" y="${shape.y}" width="${shape.w}" height="${shape.h}" rx="${shape.rx}"/>`;
          expect(src, `${name} rect`).toContain(rect);
        }
      }
    }
  });
});
