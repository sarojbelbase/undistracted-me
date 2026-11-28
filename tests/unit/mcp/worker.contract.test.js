import { describe, it, expect } from 'vitest';
import { toolsByScope } from '../../../mcp/shared/tools.js';
import { HANDLERS } from '../../../mcp/worker/handlers.js';

// Contract test: the "every remote tool has a handler" half of the M1-02
// cross-check. The manifest is the single source of truth; handlers.js must
// map every remote tool name to a handler function and map nothing extra.

const REMOTE_TOOLS = toolsByScope('remote');

describe('remote tool <-> handler contract', () => {
  it('has exactly six remote tools in the manifest', () => {
    expect(REMOTE_TOOLS).toHaveLength(6);
  });

  it('registers a handler for every remote tool', () => {
    for (const tool of REMOTE_TOOLS) {
      expect(typeof HANDLERS[tool.name], `missing handler for ${tool.name}`).toBe('function');
    }
  });

  it('maps no handler that is not a remote tool', () => {
    const remoteNames = new Set(REMOTE_TOOLS.map((t) => t.name));
    for (const name of Object.keys(HANDLERS)) {
      expect(remoteNames.has(name), `unexpected handler ${name}`).toBe(true);
    }
  });

  it('declares every remote tool read-only and idempotent', () => {
    for (const tool of REMOTE_TOOLS) {
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.idempotentHint).toBe(true);
      expect(tool.annotations.destructiveHint).toBe(false);
    }
  });
});
