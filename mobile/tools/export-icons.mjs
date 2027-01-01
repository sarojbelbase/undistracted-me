// Writes the icons the phone draws, converted from the extension's own icon files to VectorDrawables.
//   bun mobile/tools/export-icons.mjs          writes mobile/core/design/src/main/res/drawable/ic_*.xml and UmIcons.kt
//   bun mobile/tools/export-icons.mjs --check  fails (exit 1, names the file) when a written file differs or is missing
//
// The names come from the table in mobile/docs/design.md section 10 plus the marks the table uses.
// Shapes: app/icons/components/<Name>.js (createIcon), app/assets/svg/<Name>.jsx, app/assets/brand/icons/index.jsx.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const app = join(root, 'app');
const designDoc = join(root, 'mobile/docs/design.md');
const resDir = join(root, 'mobile/core/design/src/main/res/drawable');
const kotlinFile = join(root, 'mobile/core/design/src/main/kotlin/me/undistracted/design/UmIcons.kt');
const CHECK = process.argv.includes('--check');

const EXTRA_NAMES = ['PocketIcon', 'MediaIcon', 'WatcherIcon', 'GoogleIcon', 'SpotifyIcon'];
const BLACK = '#FF000000';
const SHAPES = new Set(['path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);

// ─── Names ───────────────────────────────────────────────────────────────────

/** Component names from the icon table of design.md section 10, in table order. */
function tableNames() {
  const lines = readFileSync(designDoc, 'utf8').split('\n');
  const start = lines.findIndex((l) => l.startsWith('| widget (title)'));
  if (start < 0) throw new Error('design.md: icon table not found');
  const names = [];
  for (let i = start + 2; i < lines.length && lines[i].startsWith('|'); i++) {
    const cells = lines[i].split('|').slice(1, -1).map((c) => c.trim());
    for (const cell of [cells[1], cells[2]]) {
      if (!cell || cell === 'none') continue;
      for (const raw of cell.split(',')) {
        const name = raw.trim().replaceAll('`', '');
        if (/^[A-Za-z0-9]+$/.test(name)) names.push(name);
      }
    }
  }
  return names;
}

const NAMES = [...new Set([...tableNames(), ...EXTRA_NAMES])];

/** Resource name: ic_ plus the component name in snake case. */
const resourceName = (name) => `ic_${name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/([A-Z])([A-Z][a-z])/g, '$1_$2').toLowerCase()}`;

// ─── Source reading ──────────────────────────────────────────────────────────

const camelToKebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Attributes of one tag. `{expr}` values are color or number expressions of the icon files. */
function parseAttrs(text) {
  const out = {};
  const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{((?:[^{}]|\{[^{}]*\})*)\})/g;
  for (const m of text.matchAll(re)) {
    const key = camelToKebab(m[1]);
    if (m[2] !== undefined) out[key] = m[2];
    else if (m[3] !== undefined) out[key] = m[3];
    else {
      const expr = m[4].trim();
      if (/^-?[\d.]+$/.test(expr)) out[key] = expr;
      else if (/color/i.test(expr)) out[key] = 'currentColor';
      else out[key] = `{${expr}}`; // sizes and props that the drawable does not use; see vectorXml
    }
  }
  return out;
}

/** Every tag of an SVG fragment: { tag, attrs }, the svg element included. */
function parseTags(markup) {
  const tags = [];
  const re = /<([a-zA-Z][\w]*)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\}))*)\s*\/?>/g;
  for (const m of markup.matchAll(re)) tags.push({ tag: m[1], attrs: parseAttrs(m[2]) });
  return tags;
}

/** Shape of one icon: { name, viewBox, svg, elements }. */
function readIcon(name) {
  const comp = join(app, 'icons/components', `${name}.js`);
  if (existsSync(comp)) {
    const src = readFileSync(comp, 'utf8');
    const m = src.match(/createIcon\(\s*'([^']+)'\s*,\s*'((?:[^'\\]|\\.)*)'\s*(?:,\s*(true|false)\s*)?\)/);
    if (!m) throw new Error(`${name}: createIcon call not found`);
    const stroke = m[3] === 'true';
    const body = m[2].replaceAll("\\'", "'");
    return {
      name,
      viewBox: '0 0 24 24',
      svg: { fill: stroke ? 'none' : 'currentColor', stroke: stroke ? 'currentColor' : null },
      elements: parseTags(body),
    };
  }
  const svgFile = join(app, 'assets/svg', `${name}.jsx`);
  if (existsSync(svgFile)) return fromJsx(name, readFileSync(svgFile, 'utf8'));
  const brand = join(app, 'assets/brand/icons/index.jsx');
  if (existsSync(brand)) {
    const src = readFileSync(brand, 'utf8');
    const start = src.indexOf(`export const ${name} =`);
    if (start >= 0) {
      const rest = src.slice(start + 1);
      const next = rest.indexOf('\nexport const');
      return fromJsx(name, src.slice(start, next < 0 ? undefined : start + 1 + next));
    }
  }
  throw new Error(`${name}: no shape found`);
}

function fromJsx(name, src) {
  const svgMatch = src.match(/<svg\b((?:[^>{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)>/);
  if (!svgMatch) throw new Error(`${name}: no <svg> element`);
  const vb = svgMatch[1].match(/viewBox=["']([^"']+)["']/);
  const viewBox = vb ? vb[1] : '0 0 24 24';
  const all = parseTags(src);
  const svgTag = all.find((t) => t.tag === 'svg');
  const elements = all.filter((t) => t.tag !== 'svg');
  return { name, viewBox, svg: svgTag ? svgTag.attrs : {}, elements };
}

// ─── Path data ───────────────────────────────────────────────────────────────

const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 };

/** Path data with one token per value, every command written out, arc flags read one digit at a time. */
function normalizePath(d) {
  const out = [];
  let i = 0;
  let last = null;
  const skip = () => {
    while (i < d.length && /[\s,]/.test(d[i])) i++;
  };
  const num = () => {
    skip();
    const m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(d.slice(i));
    if (!m) throw new Error(`path: number expected at ${i} in "${d}"`);
    i += m[0].length;
    return m[0];
  };
  const flag = () => {
    skip();
    const c = d[i];
    if (c !== '0' && c !== '1') throw new Error(`path: arc flag expected at ${i} in "${d}"`);
    i++;
    return c;
  };
  skip();
  while (i < d.length) {
    let cmd;
    if (/[a-zA-Z]/.test(d[i])) {
      cmd = d[i++];
      last = cmd;
    } else if (last && last !== 'Z' && last !== 'z') {
      cmd = last === 'M' ? 'L' : last === 'm' ? 'l' : last;
    } else {
      throw new Error(`path: command expected at ${i} in "${d}"`);
    }
    const upper = cmd.toUpperCase();
    if (upper === 'Z') {
      out.push('Z');
      skip();
      continue;
    }
    const count = ARGS[upper];
    if (count === undefined) throw new Error(`path: unknown command ${cmd}`);
    const args = [];
    for (let k = 0; k < count; k++) {
      if (upper === 'A' && (k === 3 || k === 4)) args.push(flag());
      else args.push(num());
    }
    out.push(cmd, ...args);
    skip();
    if (i < d.length && !/[a-zA-Z]/.test(d[i])) {
      // Implicit repeat of the same command.
      last = cmd;
    }
  }
  return out.join(' ');
}

const fmt = (x) => {
  const r = Math.round(x * 10000) / 10000;
  return String(Object.is(r, -0) ? 0 : r);
};

function rectPath(x, y, w, h, rx, ry) {
  if (!rx || !ry) return `M ${fmt(x)} ${fmt(y)} H ${fmt(x + w)} V ${fmt(y + h)} H ${fmt(x)} Z`;
  const a = `A ${fmt(rx)} ${fmt(ry)} 0 0 1`;
  return [
    `M ${fmt(x + rx)} ${fmt(y)}`,
    `H ${fmt(x + w - rx)}`,
    `${a} ${fmt(x + w)} ${fmt(y + ry)}`,
    `V ${fmt(y + h - ry)}`,
    `${a} ${fmt(x + w - rx)} ${fmt(y + h)}`,
    `H ${fmt(x + rx)}`,
    `${a} ${fmt(x)} ${fmt(y + h - ry)}`,
    `V ${fmt(y + ry)}`,
    `${a} ${fmt(x + rx)} ${fmt(y)} Z`,
  ].join(' ');
}

function ellipsePath(cx, cy, rx, ry) {
  return [
    `M ${fmt(cx - rx)} ${fmt(cy)}`,
    `A ${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx + rx)} ${fmt(cy)}`,
    `A ${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx - rx)} ${fmt(cy)} Z`,
  ].join(' ');
}

function pointsPath(points, close) {
  const nums = points.trim().split(/[\s,]+/).map(Number);
  if (nums.length < 4 || nums.length % 2) throw new Error(`bad points "${points}"`);
  const parts = [];
  for (let k = 0; k < nums.length; k += 2) parts.push(`${k ? 'L' : 'M'} ${fmt(nums[k])} ${fmt(nums[k + 1])}`);
  return parts.join(' ') + (close ? ' Z' : '');
}

function shapeData(tag, a) {
  const n = (k, def = 0) => (a[k] === undefined ? def : Number(a[k]));
  switch (tag) {
    case 'path':
      return normalizePath(a.d ?? '');
    case 'circle':
      return ellipsePath(n('cx'), n('cy'), n('r'), n('r'));
    case 'ellipse':
      return ellipsePath(n('cx'), n('cy'), n('rx'), n('ry', n('rx')));
    case 'rect': {
      const w = n('width');
      const h = n('height');
      let rx = a.rx === undefined ? (a.ry === undefined ? 0 : n('ry')) : n('rx');
      let ry = a.ry === undefined ? rx : n('ry');
      rx = Math.min(rx, w / 2);
      ry = Math.min(ry, h / 2);
      return rectPath(n('x'), n('y'), w, h, rx, ry);
    }
    case 'line':
      return `M ${fmt(n('x1'))} ${fmt(n('y1'))} L ${fmt(n('x2'))} ${fmt(n('y2'))}`;
    case 'polyline':
      return pointsPath(a.points ?? '', false);
    case 'polygon':
      return pointsPath(a.points ?? '', true);
    default:
      throw new Error(`shape ${tag} not handled`);
  }
}

// ─── VectorDrawable ──────────────────────────────────────────────────────────

const UNSUPPORTED = ['transform', 'mask', 'clip-path', 'filter', 'opacity', 'fill-opacity', 'stroke-opacity', 'gradient'];

/** The VectorDrawable of one icon. Throws when an SVG feature has no exact equivalent. */
function vectorXml(icon) {
  const [, , vbW, vbH] = icon.viewBox.trim().split(/\s+/).map(Number);
  const inherit = { fill: 'currentColor', stroke: null, ...icon.svg };
  for (const key of UNSUPPORTED) {
    if (inherit[key] !== undefined && inherit[key] !== '1') throw new Error(`svg ${key} on the icon`);
  }
  const paths = [];
  for (const { tag, attrs: a } of icon.elements) {
    if (!SHAPES.has(tag)) throw new Error(`element <${tag}> has no VectorDrawable equivalent here`);
    for (const key of UNSUPPORTED) {
      if (a[key] !== undefined && a[key] !== '1') throw new Error(`<${tag}> ${key}`);
    }
    const get = (k) => {
      const v = a[k] !== undefined ? a[k] : inherit[k];
      if (typeof v === 'string' && v.startsWith('{')) throw new Error(`<${tag}> ${k} is ${v}`);
      return v;
    };
    const fillRaw = get('fill');
    const strokeRaw = get('stroke');
    const hasFill = fillRaw !== null && fillRaw !== undefined && fillRaw !== 'none';
    const hasStroke = strokeRaw !== null && strokeRaw !== undefined && strokeRaw !== 'none';
    if (!hasFill && !hasStroke) continue;
    const lines = [`        android:pathData="${shapeData(tag, a)}"`];
    if (hasFill) {
      lines.push(`        android:fillColor="${BLACK}"`);
      if (get('fill-rule') === 'evenodd') lines.push('        android:fillType="evenOdd"');
    }
    if (hasStroke) {
      lines.push(`        android:strokeColor="${BLACK}"`);
      const sw = get('stroke-width') ?? '1';
      if (!/^[\d.]+$/.test(sw)) throw new Error(`stroke-width ${sw}`);
      lines.push(`        android:strokeWidth="${sw}"`);
      const cap = get('stroke-linecap');
      const join = get('stroke-linejoin');
      if (cap) lines.push(`        android:strokeLineCap="${cap}"`);
      if (join) lines.push(`        android:strokeLineJoin="${join}"`);
    }
    paths.push(`    <path\n${lines.join('\n')} />`);
  }
  if (paths.length === 0) throw new Error('no visible shape');
  // The longer side is 24 dp, as an SVG of 24 px; the viewport is the SVG's viewBox.
  const scale = 24 / Math.max(vbW, vbH);
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<!-- Generated by mobile/tools/export-icons.mjs. Do not edit. -->',
    '<vector xmlns:android="http://schemas.android.com/apk/res/android"',
    `    android:width="${fmt(vbW * scale)}dp"`,
    `    android:height="${fmt(vbH * scale)}dp"`,
    `    android:viewportWidth="${vbW}"`,
    `    android:viewportHeight="${vbH}">`,
    ...paths,
    '</vector>',
    '',
  ].join('\n');
}

function kotlinSource(names) {
  const rows = names.map((n) => `    val ${n}: Int = R.drawable.${resourceName(n)}`);
  const map = names.map((n) => `        "${n}" to ${n},`);
  return [
    '// Generated by mobile/tools/export-icons.mjs. Do not edit by hand.',
    'package me.undistracted.design',
    '',
    "/** The icons of the phone, named as in the extension (design.md section 10). */",
    'object UmIcons {',
    ...rows,
    '',
    '    /** Every icon by its name. */',
    '    val all: Map<String, Int> = linkedMapOf(',
    ...map,
    '    )',
    '}',
    '',
  ].join('\n');
}

// ─── Run ─────────────────────────────────────────────────────────────────────

const files = new Map(); // path -> text
const problems = [];
for (const name of NAMES) {
  try {
    files.set(join(resDir, `${resourceName(name)}.xml`), vectorXml(readIcon(name)));
  } catch (err) {
    problems.push(`${name}: ${err.message}`);
  }
}
if (problems.length) {
  console.error('Not converted, no exact equivalent (report them, do not draw a new shape):');
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
files.set(kotlinFile, kotlinSource(NAMES));

const stale = existsSync(resDir)
  ? readdirSync(resDir)
      .filter((f) => f.startsWith('ic_') && f.endsWith('.xml'))
      .map((f) => join(resDir, f))
      .filter((p) => !files.has(p))
  : [];

if (CHECK) {
  const bad = [];
  for (const [path, text] of files) {
    if (!existsSync(path) || readFileSync(path, 'utf8') !== text) bad.push(path);
  }
  for (const path of stale) bad.push(`${path} (not generated any more)`);
  if (bad.length) {
    for (const path of bad) console.error(`differs: ${path}`);
    process.exit(1);
  }
  console.log(`icons: ${files.size - 1} drawables and UmIcons.kt are up to date`);
} else {
  mkdirSync(resDir, { recursive: true });
  mkdirSync(join(kotlinFile, '..'), { recursive: true });
  for (const [path, text] of files) writeFileSync(path, text);
  for (const path of stale) rmSync(path);
  console.log(`icons: wrote ${files.size - 1} drawables and UmIcons.kt, removed ${stale.length} stale`);
}
