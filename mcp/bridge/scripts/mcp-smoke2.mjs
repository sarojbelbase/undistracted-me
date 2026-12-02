/**
 * Follow-up: write-tool roundtrip against the live extension.
 * block_site -> list_blocked_sites, save_to_pocket -> list_pocket_folders.
 */
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readFileSync } from 'node:fs';

const DIR = '/tmp/um-mcp-test';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = () => {
  try { return JSON.parse(readFileSync(`${DIR}/state.json`, 'utf8')); } catch { return null; }
};

const transport = new StdioClientTransport({
  command: process.execPath,
  args: ['src/cli.js', 'run'],
  cwd: '/Users/saroj/Codings/Github/React/undistracted-me/mcp/bridge',
  env: { ...process.env, UM_MCP_DIR: DIR, UM_MCP_PORT: '47821' },
});
const client = new Client({ name: 'um-mcp-smoke2', version: '1.0.0' });

const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  const text = (r.content || []).map((c) => c.text || JSON.stringify(c)).join(' ');
  console.error(`[smoke2] ${name} ${JSON.stringify(args)} -> ${text}`);
  return text;
};

try {
  await client.connect(transport);
  const t0 = Date.now();
  while (!state()?.connected && Date.now() - t0 < 45000) await sleep(500);
  console.error(`[smoke2] extension connected: ${Boolean(state()?.connected)}`);

  await call('block_site', { site: 'instagram.com', minutes: 30 });
  await call('block_site', { site: 'tiktok.com', minutes: 5 });
  await call('list_blocked_sites');
  await call('save_to_pocket', { text: 'MCP live test note: bridge roundtrip works' });
  await call('list_pocket_folders');
} catch (e) {
  console.error('[smoke2] FATAL', e?.stack || e);
  process.exitCode = 1;
} finally {
  try { await client.close(); } catch {}
}
