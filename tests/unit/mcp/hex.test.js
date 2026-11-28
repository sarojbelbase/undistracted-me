import { describe, it, expect } from 'vitest';
import { hexToBytes, bytesToHex } from '../../../app/mcp/hex.js';

describe('hexToBytes', () => {
  it('decodes a hex string to bytes', () => {
    const bytes = hexToBytes('00ff10');
    expect(Array.from(bytes)).toEqual([0, 255, 16]);
  });

  it('decodes uppercase hex', () => {
    expect(Array.from(hexToBytes('0AFF'))).toEqual([10, 255]);
  });

  it('ignores internal whitespace', () => {
    expect(Array.from(hexToBytes('00 ff 10'))).toEqual([0, 255, 16]);
  });

  it('throws on odd length', () => {
    expect(() => hexToBytes('0f0')).toThrow(/even length/);
  });

  it('throws on non-hex characters', () => {
    expect(() => hexToBytes('0g')).toThrow(/non-hex/);
  });

  it('throws on non-string input', () => {
    expect(() => hexToBytes(null)).toThrow();
  });
});

describe('bytesToHex', () => {
  it('encodes bytes to lowercase hex', () => {
    expect(bytesToHex(new Uint8Array([0, 255, 16]))).toBe('00ff10');
  });

  it('accepts an ArrayBuffer', () => {
    const buf = new Uint8Array([0xde, 0xad]).buffer;
    expect(bytesToHex(buf)).toBe('dead');
  });

  it('round-trips with hexToBytes', () => {
    const hex = 'a1b2c3d4e5f60718';
    expect(bytesToHex(hexToBytes(hex))).toBe(hex);
  });
});
