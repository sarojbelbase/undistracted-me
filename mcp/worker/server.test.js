// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createHandler } from './server.js';

// End-to-end smoke test over the stateless streamable-HTTP transport: a real
// SDK client talks to the handler built from the manifest, proving that
// registration, input validation (additionalProperties/required) and
// structuredContent all round-trip. Runs in the node environment so the SDK
// resolves its node shim (no DOM needed).

const CORE_REMOTE_NAMES = [
  'convert_date',
  'get_nepali_date',
  'get_nepali_month_calendar',
  'list_nepali_holidays',
];

const NEPSE_NAMES = ['get_nepse_quote', 'search_nepse_companies'];

async function connect(deps = {}) {
  const handler = createHandler(deps);
  const transport = new StreamableHTTPClientTransport(new URL('http://test.local/mcp'), {
    fetch: (url, init) => handler.fetch(new Request(url, init)),
  });
  const client = new Client({ name: 'smoke', version: '1.0.0' });
  await client.connect(transport);
  return { client, handler };
}

describe('MCP server smoke test', () => {
  it('lists the four core remote tools with read-only annotations (NEPSE off by default)', async () => {
    const { client, handler } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...CORE_REMOTE_NAMES].sort());
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true);
      expect(tool.annotations?.idempotentHint).toBe(true);
    }
    await client.close();
    await handler.close();
  });

  it('lists the NEPSE tools when NEPSE_ENABLED is "true"', async () => {
    const { client, handler } = await connect({ env: { NEPSE_ENABLED: 'true' } });
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(
      [...CORE_REMOTE_NAMES, ...NEPSE_NAMES].sort(),
    );
    await client.close();
    await handler.close();
  });

  it('calls convert_date and returns structuredContent', async () => {
    const { client, handler } = await connect();
    const result = await client.callTool({
      name: 'convert_date',
      arguments: { from: 'ad', year: 1944, month: 1, day: 1 },
    });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent.bs).toEqual({ year: 2000, month: 9, day: 17 });
    await client.close();
    await handler.close();
  });

  it('rejects unknown arguments via additionalProperties:false', async () => {
    const { client, handler } = await connect();
    const result = await client.callTool({
      name: 'get_nepali_date',
      arguments: { bogus: true },
    });
    expect(result.isError).toBe(true);
    await client.close();
    await handler.close();
  });

  it('rejects a missing required argument', async () => {
    const { client, handler } = await connect();
    const result = await client.callTool({ name: 'convert_date', arguments: { from: 'ad' } });
    expect(result.isError).toBe(true);
    await client.close();
    await handler.close();
  });
});
