/**
 * Token and pairing-state persistence for the bridge.
 *
 * The token is 256 random bits (32 bytes), hex-encoded, stored at
 * ~/.undistracted-me/token with owner-only permissions (0o600). Pairing state
 * (browser, extVersion, connection timestamps, active port) lives in
 * state.json next to it. The config directory can be overridden with the
 * UM_MCP_DIR environment variable so tests never touch the real home folder.
 *
 * @since 4.13.0
 */
import { homedir } from 'node:os';
import { join } from 'node:path';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { TOKEN_FILE, STATE_FILE } from './config.js';

/**
 * The bridge config directory, honoring UM_MCP_DIR when set.
 *
 * @returns {string}
 * @since 4.13.0
 */
export function configDir() {
  return process.env.UM_MCP_DIR || join(homedir(), '.undistracted-me');
}

/**
 * Absolute path to the stored token.
 *
 * @returns {string}
 * @since 4.13.0
 */
export function tokenPath() {
  return join(configDir(), TOKEN_FILE);
}

/**
 * Absolute path to the stored pairing state.
 *
 * @returns {string}
 * @since 4.13.0
 */
export function statePath() {
  return join(configDir(), STATE_FILE);
}

function ensureDir() {
  mkdirSync(configDir(), { recursive: true, mode: 0o700 });
}

/**
 * Returns the stored token, creating it on first run when it is missing. The
 * token is 256 random bits (32 bytes) hex-encoded and written with owner-only
 * permissions (0o600).
 *
 * @returns {string}
 * @since 4.13.0
 */
export function ensureToken() {
  ensureDir();
  const existing = readToken();
  if (existing) return existing;
  const token = randomBytes(32).toString('hex');
  writeFileSync(tokenPath(), `${token}\n`, { mode: 0o600 });
  return token;
}

/**
 * Returns the stored token, or null when it does not exist.
 *
 * @returns {string|null}
 * @since 4.13.0
 */
export function readToken() {
  const path = tokenPath();
  if (!existsSync(path)) return null;
  try {
    return readFileSync(path, 'utf8').trim();
  } catch {
    return null;
  }
}

/**
 * Deletes the stored token and pairing state (the `reset` command).
 *
 * @since 4.13.0
 */
export function resetToken() {
  for (const path of [tokenPath(), statePath()]) {
    if (existsSync(path)) rmSync(path);
  }
}

/**
 * Returns the persisted pairing state, or null when absent or unreadable.
 *
 * @returns {{ browser?: string, extVersion?: string, pairedAt?: string, connected?: boolean, connectedAt?: string, port?: number }|null}
 * @since 4.13.0
 */
export function readState() {
  const path = statePath();
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Merges `patch` into the persisted pairing state and writes it (mode 0o600).
 *
 * @param {object} patch
 * @returns {object} the merged state
 * @since 4.13.0
 */
export function writeState(patch) {
  ensureDir();
  const next = { ...readState(), ...patch };
  writeFileSync(statePath(), `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  return next;
}
