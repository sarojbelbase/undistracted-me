// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  CONSECUTIVE_FAILURE_LIMIT,
  nextConsecutiveFailure,
} from '../../../app/mcp/status.js';
import { deriveConnection } from '../../../app/components/settings/ai/mcpCopy.js';
import { normalizeMcpStatus } from '../../../app/hooks/useMcpStatus.js';
import { ai } from '../../../app/components/settings/copy/ai.js';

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

describe('what Settings shows for a status', () => {
  const paired = { enabled: true, token: 'ab' };

  it('tells a refused code and another browser apart from a missing bridge', () => {
    expect(deriveConnection(paired, { state: 'refused' })).toBe('refused');
    expect(deriveConnection(paired, { state: 'replaced' })).toBe('replaced');
    expect(deriveConnection(paired, { state: 'error' })).toBe('error');
    expect(deriveConnection(paired, { state: 'idle' })).toBe('waiting');
  });

  it('keeps both through the hook that reads storage', () => {
    for (const state of ['refused', 'replaced']) {
      expect(deriveConnection(paired, normalizeMcpStatus({ state }))).toBe(state);
    }
  });

  it('has words for both', () => {
    for (const state of ['refused', 'replaced']) {
      expect(ai.text.status[state].heading).toBeTruthy();
      expect(ai.text.line[state]).toBeTruthy();
    }
  });
});
