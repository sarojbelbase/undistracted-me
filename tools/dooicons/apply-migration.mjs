/**
 * Applies the dooicons migration:
 *
 *  1. Generates app/icons/index.jsx: 178 forwardRef components (one per
 *     react-bootstrap-icons name in use) with the same API (color/size/title/
 *     className), viewBox 0 0 24 24, and the user's chosen dooicons variant.
 *  2. Rewrites every `from 'react-bootstrap-icons'` import in app/ to a
 *     relative import of the new registry.
 *  3. Repoints the `vi.mock('react-bootstrap-icons', ...)` specifiers in the
 *     canvas/rss test suites to the registry path so the overrides keep
 *     intercepting.
 *
 * Run: bun tools/dooicons/apply-migration.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CACHE = join(ROOT, 'tools', 'dooicons', '.svg-cache');
const ICONS_DIR = join(ROOT, 'app', 'icons');

const mapping = JSON.parse(readFileSync(join(ROOT, 'tools', 'dooicons', 'mapping.json'), 'utf8'));
const choices = JSON.parse(readFileSync(join(ROOT, 'tools', 'dooicons', 'choices.json'), 'utf8'));

// Custom cartoon drafts (24x24, fill currentColor) for icons where dooicons has
// no solid. Inner markup only. (Kept in sync with build-picker.mjs.)
const CUSTOM = {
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
  Broadcast: '<circle cx="12" cy="19" r="2.2"/><path d="M6.5 14.5a8 8 0 0 1 0 2.5v-2.5ZM17.5 14.5v2.5a8 8 0 0 0 0-2.5ZM12 13a5 5 0 0 0-3.4 1.4l1.4 1.4a3 3 0 0 1 4 0l1.4-1.4A5 5 0 0 0 12 13Z"/>',
  Check2: '<path d="M4 12.5 8.5 17 14 9l1.5 1.5L8.5 20 2.5 14 4 12.5Z"/><path d="M13 9.5 15 7.5 20.5 13l-1.5 1.5L15 10.5 13 12.5l-1.5-1.5L13 9.5Z" opacity="0.6"/>',
  CheckLg: '<path d="M4.5 12.5 9.5 17.5 19.5 6.5a1.4 1.4 0 1 1 2 2L10.5 20.5a1.4 1.4 0 0 1-2 0L2.5 14.5a1.4 1.4 0 1 1 2-2Z"/>',
  CircleFill: '<circle cx="12" cy="12" r="9.5"/>',
  ClockHistory: '<path d="M12 2a10 10 0 1 1-7.07 2.93L6.7 6.7A8 8 0 1 0 12 4V2Z"/><path d="M13 7a1 1 0 1 0-2 0v5.2l3.6 2.2a1 1 0 0 0 1-1.7L13 11.2V7Z"/><path d="M7.5 1.5 9 3 7.5 4.5 6 3l1.5-1.5Z"/>',
  CodeSlash: '<path d="m9 5-6 7 6 7-1.7 1.5L.8 12.8a1 1 0 0 1 0-1.6L7.3 4 9 5Z"/><path d="m15 5 6 7-6 7 1.7 1.5 6.5-7.2a1 1 0 0 0 0-1.6L16.7 4 15 5Z"/>',
  Command: '<path fill-rule="evenodd" d="M9 5v4H5a2 2 0 1 1 0-4h4ZM9 11v4H5a2 2 0 1 0 0 4h4v-4a2 2 0 0 0-2-2h2a2 2 0 0 0 2-2 2 2 0 0 0-2-2h2a2 2 0 0 0 2 2 2 2 0 0 0 2 2h2a2 2 0 0 0-2-2h-2V5a2 2 0 1 0-2 0v6Zm6-4a2 2 0 1 1 0 4h-4V7h4Z"/>',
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

function readCached(style, name) {
  const file = join(CACHE, `${style}-${name}.svg`);
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}

function innerFromSvg(svg) {
  if (!svg) return null;
  return svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
}

// Resolve the final choice for an icon and produce its inner JSX + render kind.
function resolve(name) {
  let bucket = null;
  let doo = null;
  for (const b of ['solid', 'stroke', 'gap']) {
    if (mapping[b][name]) {
      bucket = b;
      doo = mapping[b][name];
      break;
    }
  }
  if (!bucket) return null;
  const choice =
    bucket === 'solid' || bucket === 'gap'
      ? choices.solidBucket || 'solid'
      : choices.stroke[name] || 'solid';

  let inner = null;
  let kind = 'fill';
  if (choice === 'solid') {
    const svg = readCached('solid', doo);
    inner = svg ? innerFromSvg(svg).replace(/\s*fill="currentColor"/g, '') : null;
  } else if (choice === 'stroke') {
    const svg = readCached('stroke', doo);
    inner = svg ? innerFromSvg(svg).replace(/\s*stroke="currentColor"/g, '') : null;
    kind = 'stroke';
  } else {
    inner = CUSTOM[name] || null;
  }
  return { name, doo, bucket, choice, inner, kind };
}

function renderComponent(entry) {
  const { name, kind, inner } = entry;
  const cls = SPECIAL[name] || kebab(name);
  const rootAttrs = kind === 'stroke' ? 'fill="none" stroke={color}' : 'fill={color}';
  return [
    `export const ${name} = forwardRef(function ${name}({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {`,
    `  return (`,
    `    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} ${rootAttrs} className={['bi', 'bi-${cls}', className].filter(Boolean).join(' ')} {...rest}>`,
    `      {title ? <title>{title}</title> : null}`,
    `      ${inner}`,
    `    </svg>`,
    `  );`,
    `});`,
  ].join('\n');
}

function buildRegistry(entries) {
  const header = [
    '/**',
    ' * Icon registry: dooicons (cartoon-style) replacing react-bootstrap-icons.',
    ' *',
    ' * Generated by tools/dooicons/apply-migration.mjs. Do not edit by hand.',
    ` * ${entries.length} components, one per react-bootstrap-icons name in use, each`,
    ' * a forwardRef SVG (viewBox 0 0 24 24) with the react-bootstrap-icons API:',
    ' * color, size, title, className. The `bi bi-<name>` classes are preserved.',
    ' *',
    ' * @since 5.2.0',
    ' */',
    "import { forwardRef } from 'react';",
    '',
  ].join('\n');
  return header + entries.map(renderComponent).join('\n\n') + '\n';
}

function relSpecifier(fromFile, toDir) {
  let rel = relative(dirname(fromFile), toDir).replace(/\\/g, '/');
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel;
}

function listFiles() {
  return execSync(
    `grep -rl "react-bootstrap-icons" ${ROOT}/app ${ROOT}/tests --include='*.js' --include='*.jsx'`,
    { encoding: 'utf8' },
  )
    .split('\n')
    .filter(Boolean);
}

// Collect every imported name from `import {...} from 'react-bootstrap-icons'`.
function collectImportedNames() {
  const out = execSync(
    `grep -rhoE "import \\{[^}]*\\} from ['\\"]react-bootstrap-icons['\\"]" ${ROOT}/app --include='*.js' --include='*.jsx'`,
    { encoding: 'utf8' },
  );
  const names = new Set();
  for (const line of out.split('\n')) {
    const brace = line.slice(line.indexOf('{') + 1, line.indexOf('}'));
    for (const n of brace.split(',')) {
      const t = n.trim();
      if (t) names.add(t);
    }
  }
  return names;
}

function main() {
  mkdirSync(ICONS_DIR, { recursive: true });

  const names = Object.keys(mapping.solid)
    .concat(Object.keys(mapping.stroke))
    .concat(Object.keys(mapping.gap));
  const entries = names.map(resolve).filter(Boolean);

  const failures = entries.filter((e) => !e.inner);
  if (failures.length) {
    console.error(
      'MISSING INNER for:',
      failures.map((f) => `${f.name} (${f.doo}, ${f.choice})`).join(', '),
    );
    process.exit(1);
  }

  writeFileSync(join(ICONS_DIR, 'index.jsx'), buildRegistry(entries));
  console.log(`Wrote app/icons/index.jsx (${entries.length} components)`);

  const counts = entries.reduce((a, e) => {
    a[e.choice] = (a[e.choice] || 0) + 1;
    return a;
  }, {});
  console.log('Choice breakdown:', JSON.stringify(counts));

  // Validate coverage BEFORE rewriting imports.
  const imported = collectImportedNames();
  const registryNames = new Set(entries.map((e) => e.name));
  const missing = [...imported].filter((n) => !registryNames.has(n));
  if (missing.length) {
    console.error('IMPORTED BUT NOT IN REGISTRY:', missing.join(', '));
    process.exit(1);
  }
  console.log(`Validation: ${imported.size} imported names all covered.`);

  const rewritten = [];
  for (const file of listFiles()) {
    let src = readFileSync(file, 'utf8');
    const original = src;
    src = src.replace(
      /from ['"]react-bootstrap-icons['"]/g,
      `from '${relSpecifier(file, ICONS_DIR)}'`,
    );
    src = src.replace(
      /vi\.mock\(['"]react-bootstrap-icons['"]/g,
      `vi.mock('${relSpecifier(file, ICONS_DIR)}'`,
    );
    if (src !== original) {
      writeFileSync(file, src);
      rewritten.push(file);
    }
  }
  console.log(`Rewrote ${rewritten.length} files.`);
}

main();
