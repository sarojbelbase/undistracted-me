/**
 * Builds tools/dooicons/icon-picker.html — a self-contained comparison/selection
 * page for migrating react-bootstrap-icons → dooicons.
 *
 * Run: bun tools/dooicons/build-picker.mjs
 *
 * For each of the 178 bootstrap icons in use, it shows the current bootstrap
 * glyph next to the dooicons solid + stroke variants (and a custom cartoon
 * draft where dooicons has no solid). Selections persist to localStorage.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = join(ROOT, 'node_modules', 'react-bootstrap-icons', 'dist', 'icons');
const CACHE = join(ROOT, 'tools', 'dooicons', '.svg-cache');
mkdirSync(CACHE, { recursive: true });

const mapping = JSON.parse(
  readFileSync(join(ROOT, 'tools', 'dooicons', 'mapping.json'), 'utf8'),
);

// ---------------------------------------------------------------------------
// Custom cartoon drafts (24x24, fill currentColor) for icons where dooicons
// has no solid (or no icon at all). Inner markup only.
// ---------------------------------------------------------------------------
const CUSTOM = {
  // -- gaps ----------------------------------------------------------------
  App: '<rect x="4.5" y="2.5" width="15" height="19" rx="3.5"/><rect x="9" y="19" width="6" height="1.6" rx="0.8" fill="var(--bg, #fff)" opacity="0.28"/>',
  BalloonFill: '<path d="M12 2.5c-2.9 0-5.2 2.2-5.2 5 0 1.8.6 3.2 1.6 4.1.9.9 1.1 1.6 1.1 2.9h5c0-1.3.2-2 1.1-2.9 1-.9 1.6-2.3 1.6-4.1 0-2.8-2.3-5-5.2-5Z"/><path d="M12 15.7c.9 0 1.6.7 1.6 1.6v.6h-3.2v-.6c0-.9.7-1.6 1.6-1.6Z"/><path d="M12 17.9c-.5 0-.9.5-.9 1.1V21c0 .6.4 1.1.9 1.1s.9-.5.9-1.1v-2c0-.6-.4-1.1-.9-1.1Z"/>',
  Binoculars: '<rect x="3.5" y="6.5" width="6.5" height="9" rx="3.25"/><rect x="14" y="6.5" width="6.5" height="9" rx="3.25"/><rect x="8.6" y="9.5" width="2.8" height="3" rx="1.4"/><rect x="12.6" y="9.5" width="2.8" height="3" rx="1.4"/><path d="M10 5.5V7h4V5.5l2-1.5v2.5l1.2 2H21a1.5 1.5 0 0 1 0 3h-1.5v2.25a3.25 3.25 0 0 1-3.25 3.25h-.5V14.5h-7.5V17h-.5a3.25 3.25 0 0 1-3.25-3.25V11.5H3a1.5 1.5 0 0 1 0-3h3.8l1.2-2V4l2 1.5Z"/>',
  BookFill: '<path d="M4 4.75A2.25 2.25 0 0 1 6.25 2.5H20a.75.75 0 0 1 .75.75v13.5a.75.75 0 0 1-.75.75H6.25A2.25 2.25 0 0 0 4 19.75V4.75Z"/><path d="M4 19.75c0-1.24 1-2.25 2.25-2.25H20v3H6.25A2.25 2.25 0 0 1 4 18.25v1.5Z" opacity="0.55"/>',
  BookmarkStarFill: '<path d="M5.5 3.5A2.5 2.5 0 0 1 8 1h8a2.5 2.5 0 0 1 2.5 2.5V22l-6.5-3.4L5.5 22V3.5Z"/><path d="m12 6.2 1.05 2.12 2.35.34-1.7 1.66.4 2.34L12 11.5l-2.1 1.1.4-2.34-1.7-1.66 2.35-.34L12 6.2Z" fill="var(--bg, #fff)"/>',
  CloudDrizzleFill: '<path d="M7 19.5A4.5 4.5 0 0 1 6.2 10.6 6 6 0 0 1 18 9.9a4 4 0 0 1 .6 8h-1.8a3.5 3.5 0 0 0-.9-1.4l1.1-1.1a2.3 2.3 0 0 0-1.2-3.9 4.3 4.3 0 0 0-8.4 1 3 3 0 0 0-3 4.3 3 3 0 0 0 3 2.7V19.5Z"/><path d="M8.5 21.5a1 1 0 0 1 1-1h.01a1 1 0 1 1-1.01 1Zm4 0a1 1 0 0 1 1-1h.01a1 1 0 1 1-1.01 1Zm-2-2.2a1 1 0 0 1 1-1h.01a1 1 0 1 1-1.01 1Z"/>',
  CloudFogFill: '<path d="M7 19.5A4.5 4.5 0 0 1 6.2 10.6 6 6 0 0 1 18 9.9a4 4 0 0 1 .6 8H7Z"/><rect x="6" y="20.5" width="12" height="1.6" rx="0.8"/><rect x="9" y="23" width="9" height="1.6" rx="0.8" opacity="0.55"/>',
  CloudRainHeavyFill: '<path d="M7 19.5A4.5 4.5 0 0 1 6.2 10.6 6 6 0 0 1 18 9.9a4 4 0 0 1 .6 8H7Z"/><path d="m8 21.5-.8 2.2h1.7L8 21.5Zm4 0-.8 2.2h1.7L12 21.5Zm4 0-.8 2.2h1.7L16 21.5Zm-6-1.7-.8 2.2h1.7L10 19.8Zm4 0-.8 2.2h1.7L14 19.8Z"/>',
  CloudSleetFill: '<path d="M7 19.5A4.5 4.5 0 0 1 6.2 10.6 6 6 0 0 1 18 9.9a4 4 0 0 1 .6 8H7Z"/><path d="M9 21.5 7.8 23.5h2.4L9 21.5Zm6 0L13.8 23.5h2.4L15 21.5ZM12 20.2 10.8 22h2.4L12 20.2Z"/>',
  CloudsFill: '<path d="M8 20a5 5 0 0 1-1.2-9.85A6.5 6.5 0 0 1 19.3 10 4.2 4.2 0 0 1 19 18.3h-3.2a4.6 4.6 0 0 0-.9-1.5l1-1a2.5 2.5 0 0 0-1.4-4.2 4.7 4.7 0 0 0-9.1 1.1 3.2 3.2 0 0 0-3.3 4.6 3.2 3.2 0 0 0 3.1 2.7H8Z"/><path d="M14 18.5a3 3 0 0 1-.7-5.9A4 4 0 0 1 21 12a2.6 2.6 0 0 1-.5 5.2h-3.8a3 3 0 0 0-2.7 1.3Z" opacity="0.6"/>',
  MoonStarsFill: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/><path d="m18.5 2.5.9 1.9 1.9.9-1.9.9-.9 1.9-.9-1.9-1.9-.9 1.9-.9.9-1.9Z"/>',
  ShieldLockFill: '<path d="M12 1.5 4.5 4.2v5.6c0 4.5 3.2 8.7 7.5 10.2 4.3-1.5 7.5-5.7 7.5-10.2V4.2L12 1.5Z"/><rect x="10.2" y="9.5" width="3.6" height="4.5" rx="1"/><path d="M10.8 9.5V8.6a1.2 1.2 0 0 1 2.4 0v.9Z"/>',
  SkipEndFill: '<path d="M4.5 5.5A1 1 0 0 1 6 4.7l7 5a1 1 0 0 1 0 1.6l-7 5a1 1 0 0 1-1.5-.8v-10Z"/><rect x="16.5" y="4" width="3" height="16" rx="1.5"/>',
  SkipStartFill: '<path d="M19.5 5.5a1 1 0 0 0-1.5-.8l-7 5a1 1 0 0 0 0 1.6l7 5a1 1 0 0 0 1.5-.8v-10Z"/><rect x="4.5" y="4" width="3" height="16" rx="1.5"/>',
  SlashCircleFill: '<path fill-rule="evenodd" d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm3.3-16.3a1 1 0 0 1 .1 1.4L7.1 15.4a1 1 0 0 1-1.4-1.4L14 5.8a1 1 0 0 1 1.3-.1Z"/>',
  Sliders: '<path d="M6.5 3.5a1 1 0 0 1 1 1v2.7a2.5 2.5 0 0 1 0 4.6v8.7a1 1 0 1 1-2 0v-8.7a2.5 2.5 0 0 1 0-4.6V4.5a1 1 0 0 1 1-1Z"/><path d="M17.5 3.5a1 1 0 0 1 1 1v8.7a2.5 2.5 0 0 1 0 4.6v1.7a1 1 0 1 1-2 0v-1.7a2.5 2.5 0 0 1 0-4.6V4.5a1 1 0 0 1 1-1Z"/><circle cx="6.5" cy="10" r="2"/><circle cx="17.5" cy="16" r="2"/>',
  // -- stroke-only solid drafts -------------------------------------------
  Broadcast: '<circle cx="12" cy="19" r="2.2"/><path d="M6.5 14.5a8 8 0 0 1 0 2.5v-2.5ZM17.5 14.5v2.5a8 8 0 0 0 0-2.5ZM12 13a5 5 0 0 0-3.4 1.4l1.4 1.4a3 3 0 0 1 4 0l1.4-1.4A5 5 0 0 0 12 13Z"/>',
  Check2: '<path d="M4 12.5 8.5 17 14 9l1.5 1.5L8.5 20 2.5 14 4 12.5Z"/><path d="M13 9.5 15 7.5 20.5 13l-1.5 1.5L15 10.5 13 12.5l-1.5-1.5L13 9.5Z" opacity="0.6"/>',
  CheckLg: '<path d="M4.5 12.5 9.5 17.5 19.5 6.5a1.4 1.4 0 1 1 2 2L10.5 20.5a1.4 1.4 0 0 1-2 0L2.5 14.5a1.4 1.4 0 1 1 2-2Z"/>',
  CircleFill: '<circle cx="12" cy="12" r="9.5"/>',
  ClockHistory: '<path d="M12 2a10 10 0 1 1-7.07 2.93L6.7 6.7A8 8 0 1 0 12 4V2Z"/><path d="M13 7a1 1 0 1 0-2 0v5.2l3.6 2.2a1 1 0 0 0 1-1.7L13 11.2V7Z"/><path d="M7.5 1.5 9 3 7.5 4.5 6 3l1.5-1.5Z"/>',
  CodeSlash: '<path d="m9 5-6 7 6 7-1.7 1.5L.8 12.8a1 1 0 0 1 0-1.6L7.3 4 9 5Z"/><path d="m15 5 6 7-6 7 1.7 1.5 6.5-7.2a1 1 0 0 0 0-1.6L16.7 4 15 5Z"/>',
  Command: '<path fill-rule="evenodd" d="M8 8V5.5a2.5 2.5 0 1 0-2.5 2.5H8Zm0 2.5H5.5A2.5 2.5 0 1 0 8 13V10.5Zm2.5 0V13a2.5 2.5 0 1 0 2.5-2.5H10.5Zm0-2.5h2.5A2.5 2.5 0 1 0 10.5 5.5V8Zm0 2.5h3A2.5 2.5 0 0 1 16 13v.5a2.5 2.5 0 1 1-2.5 2.5V8h-3v2.5Z" opacity="0.0"/><path fill-rule="evenodd" d="M9 9V5a3 3 0 1 0-3 3h3Zm0 2H5a3 3 0 1 0 3 3v-3Zm2-2h3V5a3 3 0 1 0-3 3Zm2 2h-2v2h2v2a3 3 0 1 0 3-3V9h-3a3 3 0 0 0-2 2Z" opacity="0.0"/><path d="M9 5v4H5a2 2 0 1 1 0-4h4ZM9 11v4H5a2 2 0 1 0 0 4h4v-4a2 2 0 0 0-2-2h2a2 2 0 0 0 2-2 2 2 0 0 0-2-2h2a2 2 0 0 0 2 2 2 2 0 0 0 2 2h2a2 2 0 0 0-2-2h-2V5a2 2 0 1 0-2 0v6Zm6-4a2 2 0 1 1 0 4h-4V7h4Z"/>',
  DashLg: '<rect x="3.5" y="10.5" width="17" height="3" rx="1.5"/>',
  GripVertical: '<circle cx="9" cy="5" r="1.4"/><circle cx="15" cy="5" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="19" r="1.4"/><circle cx="15" cy="19" r="1.4"/>',
  Link45deg: '<path d="M10.5 5.5 14 2a3.5 3.5 0 0 1 5 5l-3.5 3.5a3.5 3.5 0 0 1-4.6.3l1.4-1.4a2 2 0 0 0 2.4-.2L18 6a2 2 0 0 0-2.8-2.8l-3.3 3.3-1.4-3Z"/><path d="M13.5 18.5 10 22a3.5 3.5 0 0 1-5-5l3.5-3.5a3.5 3.5 0 0 1 4.6-.3l-1.4 1.4a2 2 0 0 0-2.4.2L6 18a2 2 0 0 0 2.8 2.8l3.3-3.3 1.4 3Z"/>',
  List: '<rect x="4" y="4.5" width="16" height="3" rx="1.5"/><rect x="4" y="10.5" width="16" height="3" rx="1.5"/><rect x="4" y="16.5" width="16" height="3" rx="1.5"/>',
  ListCheck: '<path d="m3.5 6 1.8 1.8L8.5 4.5l-1-1-2.2 2.2-1-1-1 .3Z"/><rect x="11" y="4.5" width="9" height="3" rx="1.5"/><path d="m3.5 12 1.8 1.8L8.5 10.5l-1-1-2.2 2.2-1-1-1 .3Z"/><rect x="11" y="10.5" width="9" height="3" rx="1.5"/><path d="m3.5 18 1.8 1.8 3.2-3.3-1-1-2.2 2.2-1-1-1 .3Z"/><rect x="11" y="16.5" width="9" height="3" rx="1.5"/>',
  ListNested: '<rect x="3.5" y="4.5" width="17" height="3" rx="1.5"/><rect x="6.5" y="10.5" width="14" height="3" rx="1.5"/><rect x="3.5" y="10.5" width="1.6" height="3" rx="0.8"/><rect x="9.5" y="16.5" width="11" height="3" rx="1.5"/><rect x="3.5" y="16.5" width="4" height="3" rx="1.5"/>',
  ListUl: '<circle cx="5" cy="6" r="1.6"/><circle cx="5" cy="12" r="1.6"/><circle cx="5" cy="18" r="1.6"/><rect x="9" y="4.5" width="11" height="3" rx="1.5"/><rect x="9" y="10.5" width="11" height="3" rx="1.5"/><rect x="9" y="16.5" width="11" height="3" rx="1.5"/>',
  PauseFill: '<rect x="5.5" y="4" width="4.5" height="16" rx="2"/><rect x="14" y="4" width="4.5" height="16" rx="2"/>',
  Plus: '<path d="M12 4a1.75 1.75 0 0 1 1.75 1.75v4.5h4.5a1.75 1.75 0 0 1 0 3.5h-4.5v4.5a1.75 1.75 0 0 1-3.5 0v-4.5h-4.5a1.75 1.75 0 0 1 0-3.5h4.5V5.75A1.75 1.75 0 0 1 12 4Z"/>',
  PlusLg: '<path d="M12 3a1.9 1.9 0 0 1 1.9 1.9v5.2h5.2a1.9 1.9 0 0 1 0 3.8h-5.2v5.2a1.9 1.9 0 0 1-3.8 0v-5.2H4.9a1.9 1.9 0 0 1 0-3.8h5.2V4.9A1.9 1.9 0 0 1 12 3Z"/>',
  Rss: '<circle cx="6" cy="18" r="2.5"/><path d="M4 12a8 8 0 0 1 8 8h-2.5A5.5 5.5 0 0 0 4 14.5V12Z"/><path d="M4 7a13 13 0 0 1 13 13h-2.5A10.5 10.5 0 0 0 4 9.5V7Z"/>',
  TextLeft: '<rect x="3.5" y="5" width="17" height="2.6" rx="1.3"/><rect x="3.5" y="10.7" width="12" height="2.6" rx="1.3"/><rect x="3.5" y="16.4" width="15" height="2.6" rx="1.3"/>',
  ThreeDots: '<circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/>',
  ThreeDotsVertical: '<circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/>',
  XLg: '<path d="M5.4 4.1a1.4 1.4 0 0 0-2 2L10 12l-6.6 6.9a1.4 1.4 0 1 0 2 2L12 14l6.6 6.9a1.4 1.4 0 1 0 2-2L14 12l6.6-5.9a1.4 1.4 0 0 0-2-2L12 10 5.4 4.1Z"/>',
};

// ---------------------------------------------------------------------------
// Bootstrap SVG extraction (react-bootstrap-icons dist/icons/*.js)
// ---------------------------------------------------------------------------
const SPECIAL = {
  CreditCard2FrontFill: 'credit-card-2-front-fill',
  Grid1x2Fill: 'grid-1x2-fill',
  Grid3x3GapFill: 'grid-3x3-gap-fill',
  Link45deg: 'link-45deg',
};
const kebab = (s) =>
  s
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();

function bootstrapInner(name) {
  const fn = SPECIAL[name] || kebab(name);
  const src = readFileSync(join(DIST, `${fn}.js`), 'utf8');
  const parts = [];
  // match each React.createElement("path"|"circle", { ... })
  const elRe = /createElement\("(path|circle)",\s*\{\s*([^}]*)\s*\}\)/g;
  let m;
  while ((m = elRe.exec(src))) {
    const kind = m[1];
    const body = m[2];
    const get = (k) => {
      const r = new RegExp(`${k}:\\s*"([^"]*)"`);
      const mm = body.match(r);
      return mm ? mm[1] : null;
    };
    if (kind === 'circle') {
      const cx = get('cx');
      const cy = get('cy');
      const r = get('r');
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}"/>`);
    } else {
      const d = get('d');
      const fr = get('fillRule');
      parts.push(`<path${fr ? ' fill-rule="' + fr + '"' : ''} d="${d}"/>`);
    }
  }
  return parts.join('');
}

// ---------------------------------------------------------------------------
// dooicons fetch (cached)
// ---------------------------------------------------------------------------
async function dooiconsSvg(name, style) {
  const file = join(CACHE, `${style}-${name}.svg`);
  if (existsSync(file)) return readFileSync(file, 'utf8');
  const res = await fetch(`https://dooicons.vercel.app/svg/${style}/${name}.svg`);
  if (!res.ok) return null;
  const txt = await res.text();
  writeFileSync(file, txt);
  return txt;
}

// Inner markup from a fetched dooicons svg (strip outer <svg ...>)
function innerFromSvg(svg) {
  if (!svg) return null;
  const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return inner;
}

// ---------------------------------------------------------------------------
// Assemble icon entries
// ---------------------------------------------------------------------------
const buckets = [
  ['solid', mapping.solid],
  ['stroke', mapping.stroke],
  ['gap', mapping.gap],
];

// unique dooicons names to fetch
const dooNames = new Set();
for (const [, m] of buckets) for (const n of Object.keys(m)) dooNames.add(m[n]);

async function main() {
  // fetch all needed dooicons solid+stroke (parallel, batched)
  const tasks = [];
  for (const n of dooNames) {
    tasks.push(
      (async () => {
        const solid = await dooiconsSvg(n, 'solid');
        const stroke = await dooiconsSvg(n, 'stroke');
        return [n, solid, stroke];
      })(),
    );
  }
  const fetched = new Map();
  for (const [n, solid, stroke] of await Promise.all(tasks)) {
    fetched.set(n, [solid, stroke]);
  }

  const entries = [];
  for (const [bucket, m] of buckets) {
    for (const [name, doo] of Object.entries(m)) {
      const [solid, stroke] = fetched.get(doo) || [];
      const variants = [
        { id: 'current', label: 'Current', svg: bootstrapInner(name) },
      ];
      if (innerFromSvg(solid)) {
        variants.push({ id: 'solid', label: 'Solid', svg: innerFromSvg(solid) });
      }
      if (innerFromSvg(stroke)) {
        variants.push({ id: 'stroke', label: 'Stroke', svg: innerFromSvg(stroke) });
      }
      if (CUSTOM[name]) {
        variants.push({ id: 'custom', label: 'Custom', svg: CUSTOM[name] });
      }
      entries.push({ name, bucket, doo, variants });
    }
  }

  // Google + Spotify brand entries
  const brandGoogle = await dooiconsSvg('google', 'stroke');
  const brandSpotify = await dooiconsSvg('spotify', 'solid');
  entries.push({
    name: 'GoogleIcon',
    bucket: 'brand',
    doo: 'google',
    variants: [
      {
        id: 'current',
        label: 'Current',
        svg: '<path fill="#FFC107" d="M43.6 20H24v8h11.3c-1.1 5.4-5.9 9-11.3 9-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.7 1.1 7.8 2.9L37.4 9.4C33.8 6.1 29.1 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20c11 0 20-8 20-20 0-1.3-.1-2.7-.4-4z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.5 16 19 13 24 13c3 0 5.7 1.1 7.8 2.9L37.4 9.4C33.8 6.1 29.1 4 24 4c-7.9 0-14.8 4.3-18.7 10.7z"/><path fill="#4CAF50" d="M24 44c5 0 9.6-1.9 13-5l-6-5.2C29.2 35.6 26.7 36 24 36c-5.3 0-10.1-3.5-11.3-8.8l-6.5 5C9.2 39.6 16 44 24 44z"/><path fill="#1976D2" d="M43.6 20H24v8h11.3c-.5 2.4-1.8 4.5-3.6 6l6 5.2C41 35.5 44 30.1 44 24c0-1.3-.1-2.7-.4-4z"/>',
        viewBox: '0 0 48 48',
      },
      ...(innerFromSvg(brandGoogle)
        ? [{ id: 'stroke', label: 'Stroke', svg: innerFromSvg(brandGoogle) }]
        : []),
    ],
  });
  entries.push({
    name: 'SpotifyIcon',
    bucket: 'brand',
    doo: 'spotify',
    variants: [
      {
        id: 'current',
        label: 'Current',
        svg: '<circle cx="12" cy="12" r="12" fill="#1DB954"/><path fill="#fff" d="M17.9 10.9C14.7 9 9.35 8.8 6.3 9.75c-.5.15-1-.15-1.15-.6-.15-.5.15-1 .6-1.15 3.55-1.05 9.4-.85 13.1 1.35.45.25.6.85.35 1.3-.25.35-.85.5-1.3.25zm-.1 2.8c-.25.35-.7.5-1.05.25-2.7-1.65-6.8-2.15-9.95-1.15-.4.1-.85-.1-.95-.5-.1-.4.1-.85.5-.95 3.65-1.1 8.15-.55 11.25 1.35.3.15.45.65.2 1zm-1.2 2.75c-.2.3-.55.4-.85.2-2.35-1.45-5.3-1.75-8.8-.95-.35.1-.65-.15-.75-.45-.1-.35.15-.65.45-.75 3.8-.85 7.1-.5 9.7 1.1.3.15.4.55.25.85z"/>',
      },
      ...(innerFromSvg(brandSpotify)
        ? [{ id: 'solid', label: 'Solid', svg: innerFromSvg(brandSpotify) }]
        : []),
    ],
  });

  const html = renderHtml(entries);
  writeFileSync(join(ROOT, 'tools', 'dooicons', 'icon-picker.html'), html);
  const counts = entries.reduce(
    (a, e) => {
      a[e.bucket] = (a[e.bucket] || 0) + 1;
      return a;
    },
    {},
  );
  console.log('Wrote tools/dooicons/icon-picker.html');
  console.log('Buckets:', JSON.stringify(counts), 'total', entries.length);
}

function renderHtml(entries) {
  const data = JSON.stringify(entries);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Icon migration picker — bootstrap → dooicons</title>
<style>
  :root { --bg:#0f1115; --card:#171a21; --line:#262b36; --ink:#e8eaf0; --dim:#8b93a5; --accent:#7c5cff; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; }
  header { position:sticky; top:0; z-index:10; display:flex; gap:12px; align-items:center; flex-wrap:wrap; padding:12px 20px; background:rgba(15,17,21,.92); backdrop-filter:blur(8px); border-bottom:1px solid var(--line); }
  header h1 { font-size:15px; margin:0; font-weight:600; }
  header input { background:#0b0d12; border:1px solid var(--line); color:var(--ink); border-radius:8px; padding:7px 10px; min-width:180px; }
  .filters { display:flex; gap:6px; }
  .filters button { background:#0b0d12; border:1px solid var(--line); color:var(--dim); border-radius:8px; padding:6px 10px; cursor:pointer; }
  .filters button.on { color:#fff; border-color:var(--accent); background:#221a44; }
  .stats { margin-left:auto; color:var(--dim); font-size:12px; }
  header .export { background:var(--accent); border:none; color:#fff; border-radius:8px; padding:7px 12px; cursor:pointer; font-weight:600; }
  main { padding:16px 20px 80px; display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:12px; }
  .icon-card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:12px; }
  .icon-card .head { display:flex; align-items:baseline; gap:8px; margin-bottom:10px; }
  .icon-card .name { font-weight:600; font-size:13px; }
  .icon-card .doo { color:var(--dim); font-size:11px; }
  .icon-card .tag { font-size:10px; text-transform:uppercase; letter-spacing:.04em; color:var(--dim); background:#0b0d12; border:1px solid var(--line); padding:1px 6px; border-radius:6px; }
  .variants { display:grid; grid-template-columns:repeat(auto-fit,minmax(72px,1fr)); gap:8px; }
  .variant { display:flex; flex-direction:column; align-items:center; gap:6px; padding:8px 4px; border:1px solid var(--line); border-radius:10px; cursor:pointer; position:relative; }
  .variant .glyph { width:32px; height:32px; display:flex; align-items:center; justify-content:center; }
  .variant svg { width:24px; height:24px; }
  .variant .cap { font-size:10px; color:var(--dim); }
  .variant input { position:absolute; top:6px; left:6px; }
  .variant.on { border-color:var(--accent); background:#221a44; }
  .variant.on .cap { color:#fff; }
  #export-modal { display:none; }
  .modal-mask { position:fixed; inset:0; background:rgba(0,0,0,.6); display:flex; align-items:center; justify-content:center; z-index:100; }
  .modal-box { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:16px; width:min(680px,92vw); display:flex; flex-direction:column; gap:12px; }
  .modal-head { display:flex; justify-content:space-between; align-items:center; }
  .modal-head button { background:#0b0d12; border:1px solid var(--line); color:var(--dim); border-radius:8px; padding:5px 10px; cursor:pointer; }
  #modal-json { width:100%; height:320px; background:#0b0d12; border:1px solid var(--line); color:var(--ink); border-radius:8px; padding:10px; font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace; resize:vertical; }
  .modal-actions { display:flex; gap:8px; justify-content:flex-end; }
  .modal-actions button { background:var(--accent); border:none; color:#fff; border-radius:8px; padding:7px 14px; cursor:pointer; font-weight:600; }
</style>
</head>
<body>
<header>
  <h1>Icon picker</h1>
  <input id="q" placeholder="Search icons…" />
  <div class="filters" id="filters">
    <button data-f="all" class="on">All</button>
    <button data-f="solid">Solid</button>
    <button data-f="stroke">Stroke-only</button>
    <button data-f="gap">Gap</button>
    <button data-f="brand">Brand</button>
  </div>
  <span class="stats" id="stats"></span>
  <button class="export" id="export">Export JSON</button>
</header>
<main id="grid"></main>
<script>
const DATA = ${data};
const KEY = 'dooicons-choices';
let choices = {};
try { choices = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
let filter = 'all';
let q = '';

function glyph(svg, vb) {
  return '<span class="glyph"><svg xmlns="http://www.w3.org/2000/svg" viewBox="'+(vb||'0 0 16 16')+'" fill="currentColor">'+svg+'</svg></span>';
}
// Default selection: migrate to the dooicons solid where it exists, else the
// custom cartoon solid draft (stroke/gap buckets), else the sole non-current
// variant (brand). The user can override any of these in the picker.
function recommended(e) {
  if (e.bucket === 'solid') return 'solid';
  if (e.bucket === 'stroke' || e.bucket === 'gap') return 'custom';
  const alt = e.variants.find((v) => v.id !== 'current');
  return alt ? alt.id : 'current';
}
function card(e) {
  const chosen = choices[e.name] || recommended(e);
  const tags = e.bucket==='brand' ? 'brand' : e.bucket==='solid' ? 'solid' : e.bucket==='stroke' ? 'stroke-only' : 'gap';
  const vs = e.variants.map(v => {
    const vb = v.viewBox || (v.id==='current' && e.bucket!=='brand' ? '0 0 16 16' : (e.bucket==='brand' && v.id==='current' ? v.viewBox : '0 0 24 24'));
    return '<label class="variant '+(chosen===v.id?'on':'')+'" data-name="'+e.name+'" data-v="'+v.id+'">'
      + '<input type="radio" name="c-'+e.name+'" '+(chosen===v.id?'checked':'')+'>'
      + glyph(v.svg, vb)
      + '<span class="cap">'+v.label+'</span></label>';
  }).join('');
  return '<div class="icon-card" data-name="'+e.name+'" data-bucket="'+e.bucket+'">'
    + '<div class="head"><span class="name">'+e.name+'</span><span class="doo">→ '+e.doo+'</span><span class="tag">'+tags+'</span></div>'
    + '<div class="variants">'+vs+'</div></div>';
}
function render() {
  const grid = document.getElementById('grid');
  const list = DATA.filter(e => {
    if (filter !== 'all' && e.bucket !== filter) return false;
    if (q && !(e.name.toLowerCase().includes(q) || e.doo.toLowerCase().includes(q))) return false;
    return true;
  });
  grid.innerHTML = list.map(card).join('');
  const done = DATA.filter(e => choices[e.name]).length;
  document.getElementById('stats').textContent = done+' / '+DATA.length+' chosen';
}
document.getElementById('grid').addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.tagName !== 'INPUT' || t.type !== 'radio') return;
  const label = t.closest('.variant');
  choices[label.dataset.name] = label.dataset.v;
  localStorage.setItem(KEY, JSON.stringify(choices));
  document.querySelectorAll('.variant[data-name="'+label.dataset.name+'"]').forEach(x => x.classList.toggle('on', x.dataset.v === label.dataset.v));
  render();
});
document.getElementById('filters').addEventListener('click', (ev) => {
  const b = ev.target.closest('button'); if (!b) return;
  filter = b.dataset.f;
  document.querySelectorAll('#filters button').forEach(x => x.classList.toggle('on', x===b));
  render();
});
document.getElementById('q').addEventListener('input', (ev) => { q = ev.target.value.toLowerCase(); render(); });
function buildExport() {
  const out = {};
  for (const e of DATA) out[e.name] = { choice: choices[e.name] || recommended(e), doo: e.doo, bucket: e.bucket };
  return JSON.stringify(out, null, 2);
}
function download(json) {
  try {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dooicons-choices.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) { /* fall through to the modal */ }
}
function showModal(json) {
  let m = document.getElementById('export-modal');
  if (!m) {
    m = document.createElement('div');
    m.id = 'export-modal';
    m.innerHTML = '<div class="modal-mask"><div class="modal-box">'
      + '<div class="modal-head"><strong>Your choices</strong><button id="modal-close">Close</button></div>'
      + '<textarea id="modal-json" readonly spellcheck="false"></textarea>'
      + '<div class="modal-actions"><button id="modal-copy">Copy</button></div>'
      + '</div></div>';
    document.body.appendChild(m);
    m.querySelector('#modal-close').addEventListener('click', () => { m.style.display = 'none'; });
    m.querySelector('#modal-copy').addEventListener('click', () => {
      const ta = m.querySelector('#modal-json');
      ta.select();
      const btn = m.querySelector('#modal-copy');
      const ok = () => { btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy'; }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(ta.value).then(ok).catch(() => { document.execCommand('copy'); ok(); });
      } else { document.execCommand('copy'); ok(); }
    });
  }
  m.querySelector('#modal-json').value = json;
  m.querySelector('#modal-copy').textContent = 'Copy';
  m.style.display = 'block';
  m.querySelector('#modal-json').select();
}
document.getElementById('export').addEventListener('click', () => {
  const json = buildExport();
  download(json);
  showModal(json);
});
render();
</script>
</body>
</html>`;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
