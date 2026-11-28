// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { hmacHex, safeEqualHex } from '../../../mcp/bridge/src/hmac.js';

describe('mcp/bridge hmac helpers', () => {
  const TOKEN = '00'.repeat(32); // 32-byte all-zero key
  const OTHER = 'ff'.repeat(32);

  it('produces a 64-character hex digest', () => {
    expect(hmacHex(TOKEN, 'nonce')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('matches a known HMAC-SHA256 vector', () => {
    // HMAC-SHA256(key = 32 zero bytes, message = "nonce")
    const expected =
      '0b237e29e0b0d3f5ee1d897b76c4ca9d3dbf37012afa979572554cbdc96be6ba';
    expect(hmacHex(TOKEN, 'nonce')).toBe(expected);
  });

  it('is sensitive to both the token and the nonce', () => {
    expect(safeEqualHex(hmacHex(TOKEN, 'n'), hmacHex(TOKEN, 'n'))).toBe(true);
    expect(safeEqualHex(hmacHex(TOKEN, 'n'), hmacHex(OTHER, 'n'))).toBe(false);
    expect(safeEqualHex(hmacHex(TOKEN, 'a'), hmacHex(TOKEN, 'b'))).toBe(false);
  });

  it('rejects malformed input and handles length mismatch without throwing', () => {
    expect(safeEqualHex('abcd', 'abcd')).toBe(true);
    expect(safeEqualHex('ab', 'abcd')).toBe(false); // length mismatch
    expect(safeEqualHex('abc', 'abc')).toBe(false); // odd-length hex
    expect(safeEqualHex('zz', 'zz')).toBe(false); // non-hex
    expect(safeEqualHex(123, 'abcd')).toBe(false); // non-string
  });
});
