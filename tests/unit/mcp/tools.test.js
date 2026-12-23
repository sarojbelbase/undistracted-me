import { describe, it, expect } from 'vitest';
import {
  TOOLS,
  getTool,
  toolsByScope,
  toolsByTier,
  validateTool,
} from '../../../mcp/shared/tools.js';

const SCOPES = ['remote', 'local'];
const TIERS = ['read', 'write'];
const RUNS_IN = ['worker', 'sw', 'page'];

describe('TOOLS manifest', () => {
  it('defines exactly 16 tools', () => {
    expect(TOOLS).toHaveLength(16);
  });

  it('has unique tool names', () => {
    const names = TOOLS.map((tool) => tool.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('exposes the 16 expected tool names in order', () => {
    expect(TOOLS.map((tool) => tool.name)).toEqual([
      'get_nepali_date',
      'convert_date',
      'get_nepali_month_calendar',
      'list_nepali_holidays',
      'search_nepse_companies',
      'get_nepse_quote',
      'list_blocked_sites',
      'list_pocket_folders',
      'search_pocket',
      'list_upcoming_events',
      'list_profiles',
      'block_site',
      'save_to_pocket',
      'activate_profile',
      'list_subscriptions',
      'add_subscription',
    ]);
  });

  it('has 6 remote tools and 10 local tools', () => {
    expect(toolsByScope('remote')).toHaveLength(6);
    expect(toolsByScope('local')).toHaveLength(10);
  });

  it('has 12 read tools and 4 write tools', () => {
    expect(toolsByTier('read')).toHaveLength(12);
    expect(toolsByTier('write')).toHaveLength(4);
  });

  it('uses only valid scope, tier and runsIn enum values', () => {
    for (const tool of TOOLS) {
      expect(SCOPES).toContain(tool.scope);
      expect(TIERS).toContain(tool.tier);
      expect(RUNS_IN).toContain(tool.runsIn);
    }
  });

  it('passes validateTool for every tool', () => {
    for (const tool of TOOLS) {
      expect(validateTool(tool)).toEqual([]);
    }
  });

  it('has a valid JSON Schema object as inputSchema for every tool', () => {
    for (const tool of TOOLS) {
      expect(tool.inputSchema).toBeTypeOf('object');
      expect(Array.isArray(tool.inputSchema)).toBe(false);
      expect(tool.inputSchema.type).toBe('object');
    }
  });

  it('sets additionalProperties to false on every tool (all reject extras)', () => {
    for (const tool of TOOLS) {
      expect(tool.inputSchema.additionalProperties).toBe(false);
    }
  });

  it('annotates every remote tool as read-only and idempotent', () => {
    for (const tool of toolsByScope('remote')) {
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.idempotentHint).toBe(true);
    }
  });

  it('marks every remote tool as tier "read"', () => {
    for (const tool of toolsByScope('remote')) {
      expect(tool.tier).toBe('read');
    }
  });

  it('annotates local read tools with readOnlyHint and idempotentHint true', () => {
    for (const tool of toolsByScope('local').filter((t) => t.tier === 'read')) {
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.idempotentHint).toBe(true);
    }
  });

  it('annotates local write tools with readOnlyHint false', () => {
    for (const tool of toolsByScope('local').filter((t) => t.tier === 'write')) {
      expect(tool.annotations.readOnlyHint).toBe(false);
    }
  });

  it('flags the get_nepse_quote description as delayed and not financial advice', () => {
    const quote = getTool('get_nepse_quote');
    expect(quote.description).toMatch(/delayed/i);
    expect(quote.description).toMatch(/not financial advice/i);
  });

  it('says that switching reloads pages and keeps sites blocked', () => {
    const { description } = getTool('activate_profile');
    expect(description).toMatch(/reload/i);
    expect(description).toMatch(/stay blocked/i);
  });

  it('mentions no removed profile feature', () => {
    for (const name of ['list_profiles', 'activate_profile', 'list_blocked_sites']) {
      expect(getTool(name).description).not.toMatch(/schedule|strict|allowAiSwitch|preset|profile rule/i);
    }
  });

  it('flags search_pocket results as truncated and capped', () => {
    const pocket = getTool('search_pocket');
    expect(pocket.description).toMatch(/truncated/i);
    expect(pocket.description).toMatch(/capped/i);
  });
});

describe('getTool', () => {
  it('returns the matching tool', () => {
    expect(getTool('block_site').title).toBe('Block site');
  });

  it('returns undefined for an unknown name', () => {
    expect(getTool('does_not_exist')).toBeUndefined();
  });
});

describe('toolsByScope', () => {
  it('returns only tools with the requested scope', () => {
    for (const tool of toolsByScope('local')) {
      expect(tool.scope).toBe('local');
    }
  });

  it('returns an empty array for an unknown scope', () => {
    expect(toolsByScope('nope')).toEqual([]);
  });
});

describe('toolsByTier', () => {
  it('returns only tools with the requested tier', () => {
    for (const tool of toolsByTier('write')) {
      expect(tool.tier).toBe('write');
    }
  });

  it('returns an empty array for an unknown tier', () => {
    expect(toolsByTier('nope')).toEqual([]);
  });
});

describe('validateTool', () => {
  const base = {
    name: 'test_tool',
    scope: 'remote',
    tier: 'read',
    runsIn: 'worker',
    title: 'Test tool',
    description: 'A test tool.',
    inputSchema: { type: 'object', additionalProperties: false },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  };

  it('returns no errors for a valid tool', () => {
    expect(validateTool(base)).toEqual([]);
  });

  it('reports missing required fields', () => {
    const errors = validateTool({ name: 'x' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join(' ')).toMatch(/scope/);
    expect(errors.join(' ')).toMatch(/tier/);
    expect(errors.join(' ')).toMatch(/title/);
  });

  it('reports a bad scope enum value', () => {
    expect(validateTool({ ...base, scope: 'cloud' }).join(' ')).toMatch(/scope/);
  });

  it('reports a bad tier enum value', () => {
    expect(validateTool({ ...base, tier: 'delete' }).join(' ')).toMatch(/tier/);
  });

  it('reports a bad runsIn enum value', () => {
    expect(validateTool({ ...base, runsIn: 'iframe' }).join(' ')).toMatch(/runsIn/);
  });

  it('reports a non-object inputSchema', () => {
    expect(validateTool({ ...base, inputSchema: 'nope' }).join(' ')).toMatch(/inputSchema/);
  });

  it('reports an inputSchema missing type "object"', () => {
    expect(validateTool({ ...base, inputSchema: { type: 'string' } }).join(' ')).toMatch(
      /inputSchema/,
    );
  });

  it('reports a duplicate name when existingNames is passed', () => {
    const errors = validateTool({ ...base, name: 'block_site' }, ['block_site']);
    expect(errors.join(' ')).toMatch(/duplicate name "block_site"/);
  });

  it('does not report a duplicate when existingNames is omitted', () => {
    expect(validateTool({ ...base, name: 'block_site' })).toEqual([]);
  });
});
