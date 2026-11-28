// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ensureToken,
  readToken,
  resetToken,
  readState,
  writeState,
  tokenPath,
} from '../../../mcp/bridge/src/store.js';

describe('mcp/bridge token store', () => {
  let dir;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'um-mcp-store-'));
    process.env.UM_MCP_DIR = dir;
  });

  afterAll(() => {
    delete process.env.UM_MCP_DIR;
    rmSync(dir, { recursive: true, force: true });
  });

  it('creates a 64-hex token with owner-only permissions, idempotently', () => {
    const token = ensureToken();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(readToken()).toBe(token);
    expect(statSync(tokenPath()).mode & 0o777).toBe(0o600);
    expect(ensureToken()).toBe(token);
  });

  it('round-trips pairing state and clears it on reset', () => {
    writeState({ browser: 'chrome', extVersion: '4.13.0' });
    expect(readState().browser).toBe('chrome');
    expect(readState().extVersion).toBe('4.13.0');

    resetToken();
    expect(readToken()).toBeNull();
    expect(readState()).toBeNull();
  });
});
