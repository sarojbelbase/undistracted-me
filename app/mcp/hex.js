/**
 * Pure hex <-> byte helpers for the bridge handshake.
 *
 * Service-worker only. The bridge HMACs the challenge nonce keyed by the token
 * decoded from hex, so the client must turn the stored hex token into raw key
 * bytes and its HMAC digest back into hex. These are split out as pure
 * functions so they unit-test without WebCrypto (the signing itself is covered
 * by the M2-08 bridge integration test).
 *
 * @since 4.13.0
 */

/**
 * Decodes a hex string into a Uint8Array. Throws on malformed input (odd
 * length, non-hex characters or a non-string).
 *
 * @param {string} hex
 * @returns {Uint8Array}
 * @since 4.13.0
 */
export function hexToBytes(hex) {
  if (typeof hex !== 'string') throw new TypeError('hex must be a string');
  const clean = hex.replace(/\s+/g, '');
  if (clean.length % 2 !== 0) throw new Error('hex string must have an even length');
  if (!/^[0-9a-fA-F]*$/.test(clean)) throw new Error('hex string contains non-hex characters');
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/**
 * Encodes a byte array (or ArrayBuffer view) as a lowercase hex string.
 *
 * @param {Uint8Array|ArrayBuffer|ArrayLike<number>} bytes
 * @returns {string}
 * @since 4.13.0
 */
export function bytesToHex(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let hex = '';
  for (let i = 0; i < arr.length; i++) {
    hex += arr[i].toString(16).padStart(2, '0');
  }
  return hex;
}
