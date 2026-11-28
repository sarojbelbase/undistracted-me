import { describe, it, expect } from 'vitest';
import { TELEMETRY_EVENTS } from '../../../app/utilities/telemetry/constants.js';

describe('local MCP telemetry events', () => {
  it('exposes the six MCP lifecycle and call events', () => {
    expect(TELEMETRY_EVENTS.MCP_ENABLED).toBe('mcp_enabled');
    expect(TELEMETRY_EVENTS.MCP_DISABLED).toBe('mcp_disabled');
    expect(TELEMETRY_EVENTS.MCP_PAIRED).toBe('mcp_paired');
    expect(TELEMETRY_EVENTS.MCP_CONNECTED).toBe('mcp_connected');
    expect(TELEMETRY_EVENTS.MCP_DISCONNECTED).toBe('mcp_disconnected');
    expect(TELEMETRY_EVENTS.MCP_CALL).toBe('mcp_call');
  });

  it('keeps every event name snake_case and unique', () => {
    const names = Object.values(TELEMETRY_EVENTS);
    for (const name of names) expect(name).toMatch(/^[a-z][a-z0-9_]*$/);
    expect(new Set(names).size).toBe(names.length);
  });

  it('is frozen so call sites cannot mutate the event registry', () => {
    expect(Object.isFrozen(TELEMETRY_EVENTS)).toBe(true);
  });
});
