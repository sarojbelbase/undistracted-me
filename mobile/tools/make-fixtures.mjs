#!/usr/bin/env bun
// Runs the extension's own JS on the cases of mobile/tools/fixtures/*.mjs and writes
// what it gave as JSON, which the Kotlin ports are tested against.
//
//   bun mobile/tools/make-fixtures.mjs [name...]           write
//   bun mobile/tools/make-fixtures.mjs [name...] --check   fail when a file differs
//
// A fixture file: export default { module?: 'sync', <name>: { fn, cases: [{ args, now?, zone? }] } }

import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DEFAULT_NOW, resetEnv, setClock } from './fixtures/_env.mjs';

const DEFAULT_ZONE = 'Asia/Kathmandu';
const here = dirname(fileURLToPath(import.meta.url));
const mobile = resolve(here, '..');
const self = fileURLToPath(import.meta.url);

/** JSON has no undefined, Date, NaN or Infinity, so they are written as marked objects. */
function encode(value) {
  if (value === undefined) return { $undefined: true };
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : { $number: String(value) };
  if (value instanceof Date) return { $date: encode(value.getTime()) };
  if (Array.isArray(value)) return Array.from(value, encode);
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) throw new Error(`cannot write a ${proto.constructor.name}`);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)]));
}

async function load(name) {
  const file = (await import(pathToFileURL(join(here, 'fixtures', `${name}.mjs`)).href)).default;
  const { module = 'model', ...groups } = file;
  return { module, groups };
}

const zoneOf = (c) => c.zone ?? DEFAULT_ZONE;

/** In a child process whose TZ is `zone`: every case of that zone, keyed "<name>/<index>". */
async function runZone(name, zone, outFile) {
  const { groups } = await load(name);
  const results = {};
  for (const [fnName, { fn, cases }] of Object.entries(groups)) {
    for (const [i, c] of cases.entries()) {
      if (zoneOf(c) !== zone) continue;
      const now = c.now ?? DEFAULT_NOW;
      resetEnv();
      setClock(now);
      // Code that makes ids from chance gives the same id in every run.
      Math.random = () => 0.123456789;
      const args = encode(c.args);
      let out;
      try {
        out = encode(await fn(...structuredClone(c.args)));
      } catch (e) {
        out = { $error: String(e?.message ?? e) };
      }
      results[`${fnName}/${i}`] = { args, now, zone, out };
    }
  }
  writeFileSync(outFile, JSON.stringify(results));
}

async function build(name) {
  const { module, groups } = await load(name);
  const zones = new Set(Object.values(groups).flatMap((g) => g.cases.map(zoneOf)));
  const scratch = mkdtempSync(join(tmpdir(), 'um-fixtures-'));
  const results = {};
  try {
    for (const [i, zone] of [...zones].entries()) {
      new Intl.DateTimeFormat('en', { timeZone: zone }); // a typo in TZ would silently mean UTC
      const outFile = join(scratch, `${i}.json`);
      const child = Bun.spawnSync([process.execPath, self, '--child', name, zone, outFile], {
        env: { ...process.env, TZ: zone },
        stdout: 'inherit',
        stderr: 'inherit',
      });
      if (child.exitCode !== 0) throw new Error(`${name}: the run for ${zone} failed`);
      Object.assign(results, JSON.parse(readFileSync(outFile, 'utf8')));
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }

  // One case on a line, so a change shows as that case in a diff.
  const body = Object.entries(groups).map(([fnName, { cases }]) => {
    const lines = cases.map((_, i) => `    ${JSON.stringify(results[`${fnName}/${i}`])}`);
    return `  ${JSON.stringify(fnName)}: [\n${lines.join(',\n')}\n  ]`;
  });
  return {
    path: join(mobile, 'core', module, 'src/test/resources/fixtures', `${name}.json`),
    text: `{\n${body.join(',\n')}\n}\n`,
  };
}

async function main(argv) {
  const check = argv.includes('--check');
  let names = argv.filter((a) => a !== '--check');
  if (!names.length) {
    names = readdirSync(join(here, 'fixtures'))
      .filter((f) => f.endsWith('.mjs') && !f.startsWith('_'))
      .map((f) => f.slice(0, -4))
      .sort();
  }
  let stale = 0;
  for (const name of names) {
    const { path, text } = await build(name);
    const shown = relative(resolve(mobile, '..'), path);
    if (!check) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
      console.log(`wrote ${shown}`);
    } else if (!existsSync(path) || readFileSync(path, 'utf8') !== text) {
      console.error(`differs from the JS: ${shown} (run bun mobile/tools/make-fixtures.mjs ${name})`);
      stale += 1;
    } else {
      console.log(`ok ${shown}`);
    }
  }
  process.exit(stale ? 1 : 0);
}

const argv = process.argv.slice(2);
if (argv[0] === '--child') {
  await runZone(argv[1], argv[2], argv[3]);
  process.exit(0);
} else {
  await main(argv);
}
