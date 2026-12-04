/**
 * Builds the notch strip harness with Vite and serves it statically on port
 * 4100. Playwright starts this as its webServer (see notch-strip.config.js).
 *
 * Port 4100 is deliberately not 3000, so it never collides with the Vite dev
 * server the other specs use.
 */

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join, normalize, extname } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(HERE, 'dist');
const PORT = 4100;

const build = spawnSync('bunx', ['vite', 'build', '--config', 'vite.harness.config.mjs'], {
  cwd: HERE,
  stdio: 'inherit',
});
if (build.status !== 0) {
  console.error('notch harness build failed');
  process.exit(build.status ?? 1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
};

const server = Bun.serve({
  port: PORT,
  hostname: '127.0.0.1',
  async fetch(req) {
    const url = new URL(req.url);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';
    const filePath = normalize(join(DIST, pathname));
    if (!filePath.startsWith(DIST + '/') && filePath !== DIST) {
      return new Response('forbidden', { status: 403 });
    }
    const f = Bun.file(filePath);
    if (!(await f.exists())) {
      return new Response('not found', { status: 404 });
    }
    return new Response(f, {
      headers: { 'content-type': MIME[extname(filePath)] ?? 'application/octet-stream' },
    });
  },
});

console.log(`notch harness served at http://127.0.0.1:${server.port}`);
