/**
 * HMAC-SHA256 helpers for the bridge handshake.
 *
 * The token is the shared secret. The extension and the bridge each prove they
 * have it by HMAC-ing the other side's nonce; the bridge verifies the digest in
 * constant time so a timing side channel cannot leak the token.
 *
 * @since 4.13.0
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Hex HMAC-SHA256 of `nonce` keyed by the token bytes.
 *
 * @param {string} tokenHex the token, hex-encoded
 * @param {string} nonce the challenge nonce
 * @returns {string} hex digest
 * @since 4.13.0
 */
export function hmacHex(tokenHex, nonce) {
  return createHmac('sha256', Buffer.from(tokenHex, 'hex')).update(nonce).digest('hex');
}

/**
 * Constant-time comparison of two hex strings, compared as their decoded
 * bytes. Returns false (rather than throwing) when the lengths differ, which
 * cannot happen for two well-formed 32-byte HMAC digests.
 *
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 * @since 4.13.0
 */
export function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const HEX = /^[0-9a-fA-F]*$/;
  if (!HEX.test(a) || !HEX.test(b)) return false;
  if (a.length % 2 !== 0 || b.length % 2 !== 0) return false;
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
