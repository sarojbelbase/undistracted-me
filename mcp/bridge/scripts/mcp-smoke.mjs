/**
 * Throwaway end-to-end smoke test for the local MCP bridge.
 *
 * Spawns the bridge over stdio (which also hosts the loopback WebSocket the
 * extension pairs to), waits for the extension to authenticate, then exercises
 * tools/list plus every local tool against the live extension.
 *
 * NOT part of the release. Delete after the manual test.
 */
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readFileSync, existsSync } from 'node:fs';

const DIR = process.env.UM_MCP_DIR || '/tmp/um-mcp-test';
const statePath = `${DIR}/state.json`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readState() {
  try {
    return JSON.parse(readFileSync(statePath, 'utf8'));
  } catch {
    return null;
  }
}

async function waitForExtension(timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const st = readState();
    if (st && st.connected) return st;
    await sleep(500);
  }
  return null;
}

const transport = new StdioClientTransport({
  command: process.execPath,
  args: ['src/cli.js', 'run'],
  cwd: '/Users/saroj/Codings/Github/React/undistracted-me/mcp/bridge',
  env: { ...process.env, UM_MCP_DIR: DIR, UM_MCP_PORT: '47821' },
});

const client = new Client({ name: 'um-mcp-smoke', version: '1.0.0' });

const out = [];
const log = (label, value) => {
  out.push(`${label}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);
  console.error(`[smoke] ${label}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);
};

try {
  await client.connect(transport);
  log('MCP connected', 'ok');

  const list = await client.listTools();
  log('tool count', String(list.tools.length));
  log('tool names', list.tools.map((t) => t.name).join(', '));

  log('waiting for extension pairing', `state.json=${statePath}`);
  const state = await waitForExtension();
  if (!state) {
    log('EXTENSION PAIRED', 'NO (timed out)');
    process.exitCode = 2;
  } else {
    log('EXTENSION PAIRED', `${state.browser} ${state.extVersion} at ${state.pairedAt}`);
  }

  const call = async (name, args = {}) => {
    try {
      const r = await client.callTool({ name, arguments: args });
      const text = (r.content || [])
        .map((c) => c.text || JSON.stringify(c))
        .join(' ');
      log(`call ${name}${Object.keys(args).length ? ' ' + JSON.stringify(args) : ''}`, text);
      return r;
    } catch (e) {
      log(`call ${name} ERROR`, String(e));
      return null;
    }
  };

  // Read tools
  await call('list_blocked_sites');
  await call('list_profiles');
  await call('list_upcoming_events', { days: 7 });
  await call('list_pocket_folders');
  await call('search_pocket', { query: 'test' });

  // Write tools
  await call('activate_profile', { profile: 'Work' });
  await call('list_profiles');

  process.exitCode = 0;
} catch (e) {
  log('FATAL', String(e?.stack || e));
  process.exitCode = 1;
} finally {
  try {
    await client.close();
  } catch {
    /* noop */
  }
  console.log('\n=== SMOKE RESULT ===');
  console.log(out.join('\n'));
}
