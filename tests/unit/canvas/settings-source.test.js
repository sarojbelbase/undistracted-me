/**
 * Source ratchet for the Settings panel: the tabs are built from the shared
 * `app/components/ui/` primitives, so hand-rolled type sizes, hex colours,
 * hover style hacks and the retired `SectionLabel` must not creep back in.
 * `CanvasBackgroundPicker.jsx` is excepted: it draws overlays on photos.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..', '..', 'app', 'components');
const settingsDir = join(root, 'settings');

const files = readdirSync(settingsDir)
  .filter((f) => f.endsWith('.jsx') && f !== 'CanvasBackgroundPicker.jsx')
  .map((f) => [`settings/${f}`, join(settingsDir, f)]);
files.push(['Settings.jsx', join(root, 'Settings.jsx')]);

const FORBIDDEN = [
  ['inline fontSize', /fontSize\s*:/],
  ['hover style hack', /onMouseEnter=\{e => \{ e\.currentTarget\.style/],
  ['hex colour', /#[0-9a-fA-F]{3,6}\b/],
  ['SectionLabel', /SectionLabel/],
];

describe('settings source', () => {
  it.each(files)('%s uses no hand-rolled styling', (_name, path) => {
    const src = readFileSync(path, 'utf8');
    for (const [label, re] of FORBIDDEN) {
      expect(src.match(re), `${label} in ${_name}`).toBeNull();
    }
  });
});
