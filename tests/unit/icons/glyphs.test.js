/**
 * The notch draws its icons from `app/icons/glyphs.js` (plain data) because the
 * content script cannot import the JSX registry. This guard keeps that file a
 * strict subset of the extension's dooicons: every shape must appear verbatim in
 * the registry's per-icon modules in `app/icons/components/` (or the focus-mode
 * rain icon), so there is one icon set.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { GLYPHS, LINES } from '../../../app/icons/glyphs';

const iconModule = (name) => `app/icons/components/${name}.js`;
const registryFor = (name) => (existsSync(iconModule(name)) ? readFileSync(iconModule(name), 'utf8') : '');
const rain = readFileSync('app/assets/svg/RainNoiseIcon.jsx', 'utf8');

const sourceFor = (name) => (name === 'RainNoise' ? rain : registryFor(name));

describe('notch glyphs', () => {
  it('draws every line icon with the path, width and round ends of the registry', () => {
    expect(Object.keys(LINES).length).toBeGreaterThan(20);
    for (const [name, d] of Object.entries(LINES)) {
      const src = registryFor(name);
      expect(src, name).toContain(`export const ${name} = /*#__PURE__*/ createIcon(`);
      expect(src, `${name} path`).toContain(` d="${d}"`);
      expect(src.match(/<path/g), `${name} is one line`).toHaveLength(1);
      expect(src, `${name} width`).toContain('stroke-width="2"');
      expect(src, `${name} ends`).toContain('stroke-linecap="round"');
    }
  });

  it('has at least one shape per glyph', () => {
    for (const [name, shapes] of Object.entries(GLYPHS)) {
      expect(shapes.length, name).toBeGreaterThan(0);
    }
  });

  it('only contains registry components', () => {
    for (const name of Object.keys(GLYPHS)) {
      if (name === 'RainNoise') continue;
      expect(registryFor(name), name).toContain(`export const ${name} = /*#__PURE__*/ createIcon(`);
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
