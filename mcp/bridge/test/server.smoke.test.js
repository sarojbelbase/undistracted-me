// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { toolsByScope } from '../../shared/tools.js';

const LOCAL_TOOLS = toolsByScope('local');
const LOCAL_NAMES = LOCAL_TOOLS.map((t) => t.name).sort();
const BRIDGE_DIR = fileURLToPath(new URL('..', import.meta.url));

let dir;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'um-mcp-smoke-'));
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('bridge stdio smoke test', () => {
  it(
    'lists the local tools through the bridge over stdio',
    async () => {
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: ['src/cli.js', 'run'],
        cwd: BRIDGE_DIR,
        env: { ...process.env, UM_MCP_DIR: dir, UM_MCP_PORT: '0' },
        stderr: 'ignore',
      });
      const client = new Client({ name: 'smoke', version: '1.0.0' });
      await client.connect(transport);

      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual(LOCAL_NAMES);
      for (const tool of tools) {
        const def = LOCAL_TOOLS.find((d) => d.name === tool.name);
        expect(def).toBeTruthy();
        expect(tool.annotations?.readOnlyHint).toBe(def.annotations.readOnlyHint);
      }

      await client.close();
    },
    30_000,
  );
});
