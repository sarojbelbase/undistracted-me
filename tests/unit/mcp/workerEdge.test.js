// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { corsHeaders } from '../../../mcp/worker/config.js';
import { rateLimit } from '../../../mcp/worker/ratelimit.js';

describe('the worker edge', () => {
  it('lets a browser client send the MCP headers', () => {
    const allowed = corsHeaders('http://localhost:6274')['Access-Control-Allow-Headers'].toLowerCase();
    for (const header of ['content-type', 'mcp-protocol-version', 'mcp-method', 'mcp-name']) {
      expect(allowed).toContain(header);
    }
  });

  it('counts one caller once, whatever path is asked for', async () => {
    const call = (path) =>
      rateLimit(
        {},
        new Request(`https://mcp.example${path}`, { headers: { 'cf-connecting-ip': '203.0.113.9' } }),
        { limit: 2 },
      );
    expect(await call('/mcp')).toBeNull();
    expect(await call('/a')).toBeNull();
    expect((await call('/b'))?.status).toBe(429);
  });
});
