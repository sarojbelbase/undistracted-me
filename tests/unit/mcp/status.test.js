// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  CONSECUTIVE_FAILURE_LIMIT,
  nextConsecutiveFailure,
} from '../../../app/mcp/status.js';

describe('mcp/bridge connection status counter', () => {
  it('counts consecutive failures up from zero', () => {
    expect(nextConsecutiveFailure(0)).toEqual({ failures: 1, errored: false });
    expect(nextConsecutiveFailure(1)).toEqual({ failures: 2, errored: false });
  });

  it('flags the error state at the third consecutive failure', () => {
    expect(nextConsecutiveFailure(2)).toEqual({ failures: 3, errored: true });
    expect(nextConsecutiveFailure(5)).toEqual({ failures: 6, errored: true });
  });

  it('treats a missing count as starting from zero', () => {
    expect(nextConsecutiveFailure(undefined)).toEqual({
      failures: 1,
      errored: false,
    });
  });

  it('exposes the limit as three', () => {
    expect(CONSECUTIVE_FAILURE_LIMIT).toBe(3);
  });
});
