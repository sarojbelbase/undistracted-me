/**
 * Copies the tool manifest into the bridge. npm packs only this folder, so the
 * published package cannot import mcp/shared/tools.js. Runs before every pack
 * and by hand after that file changes: node mcp/bridge/scripts/sync-tools.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const HEADER =
  '// A copy of mcp/shared/tools.js. Edit that file, then run mcp/bridge/scripts/sync-tools.mjs.\n';

const source = new URL('../../shared/tools.js', import.meta.url);
const target = new URL('../src/tools.js', import.meta.url);

writeFileSync(target, HEADER + readFileSync(source, 'utf8'));
