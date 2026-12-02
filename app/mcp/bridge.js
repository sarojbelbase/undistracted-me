/**
 * Extension-side WebSocket client for the local MCP bridge.
 *
 * Service-worker only: this module must never be imported by the new-tab page
 * bundle. It speaks the bridge handshake (challenge -> auth -> ready), answers
 * tool calls through the local registry behind the guard, answers the bridge's
 * pings, and reconnects with exponential backoff. The HMAC is computed here
 * with WebCrypto, never in a page context.
 *
 * @since 4.13.0
 */
import { STORAGE_KEYS } from '../constants/storageKeys.js';
import { getTool, toolsByScope } from '../../mcp/shared/tools.js';
import {
  PORT_RANGE,
  CONNECT_TIMEOUT_MS,
  INITIAL_BACKOFF_MS,
  MAX_BACKOFF_MS,
  MCP_DEFAULT_STATE,
  LOOPBACK_ORIGIN,
  EXT_VERSION,
  MAX_RESULTS,
  normalizeMcpConfig,
} from './config.js';
import { hexToBytes, bytesToHex } from './hex.js';
import { getHandler } from './registry.js';
import {
  allowedTier,
  groupFor,
  groupEnabled,
  enforceRateLimit,
  enforceSizeCaps,
  wrapUntrusted,
} from './guard.js';
import { logCall } from './activityLog.js';
import { track, TELEMETRY_EVENTS } from '../utilities/telemetry/index.js';
import { writeMcpStatus, clearMcpStatus, nextConsecutiveFailure } from './status.js';

let socket = null;
let authenticated = false;
let connecting = false;
let disposed = false;
let backoffMs = INITIAL_BACKOFF_MS;
let reconnectTimer = null;
let rateState = null;
let consecutiveFailures = 0;

function isConnected() {
  return Boolean(socket && socket.readyState === WebSocket.OPEN && authenticated);
}

function detectBrowser() {
  try {
    if (typeof navigator !== 'undefined' && /Firefox\//.test(navigator.userAgent)) {
      return 'firefox';
    }
  } catch {
    /* navigator unavailable */
  }
  return 'chrome';
}

function currentExtVersion() {
  try {
    const version = chrome.runtime?.getManifest?.().version;
    if (typeof version === 'string' && version) return version;
  } catch {
    /* manifest unavailable */
  }
  return EXT_VERSION;
}

async function readConfig() {
  if (typeof chrome === 'undefined' || !chrome.storage?.local?.get) {
    return normalizeMcpConfig(MCP_DEFAULT_STATE);
  }
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.MCP);
    return normalizeMcpConfig(result?.[STORAGE_KEYS.MCP]);
  } catch {
    return normalizeMcpConfig(MCP_DEFAULT_STATE);
  }
}

async function requestHostPermissionIfNeeded() {
  if (
    typeof chrome === 'undefined' ||
    !chrome.permissions?.contains ||
    !chrome.permissions?.request
  ) {
    return;
  }
  try {
    const has = await chrome.permissions.contains({ origins: [LOOPBACK_ORIGIN] });
    if (!has) await chrome.permissions.request({ origins: [LOOPBACK_ORIGIN] });
  } catch {
    // Best-effort: a loopback WebSocket does not strictly require the optional
    // host permission, and the request may be refused without a user gesture.
  }
}

/**
 * HMAC-SHA256 of the challenge nonce (UTF-8 bytes) keyed by the token decoded
 * from hex, emitted as a hex string. Mirrors the bridge's
 * createHmac('sha256', Buffer.from(tokenHex,'hex')).update(nonce).digest('hex').
 *
 * @param {string} tokenHex
 * @param {string} nonce
 * @returns {Promise<string>}
 * @since 4.13.0
 */
async function hmacSha256Hex(tokenHex, nonce) {
  const key = await crypto.subtle.importKey(
    'raw',
    hexToBytes(tokenHex),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(nonce));
  return bytesToHex(new Uint8Array(signature));
}

/**
 * Opens a socket to one port, completes the handshake and resolves the live
 * socket, or resolves null when the port is refused, the handshake fails or
 * the connect timeout elapses.
 *
 * @param {number} port
 * @param {string} tokenHex
 * @param {'chrome'|'firefox'} browser
 * @param {string[]} tools
 * @returns {Promise<WebSocket|null>}
 */
function openAndHandshake(port, tokenHex, browser, tools) {
  return new Promise((resolve) => {
    let ws;
    let settled = false;

    const fail = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        /* already closed */
      }
      resolve(null);
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ws);
    };

    const timer = setTimeout(fail, CONNECT_TIMEOUT_MS);

    try {
      ws = new WebSocket(`ws://127.0.0.1:${port}`);
    } catch {
      fail();
      return;
    }

    let authed = false;

    ws.onopen = () => {
      /* wait for the challenge */
    };
    ws.onerror = () => fail();
    ws.onclose = () => fail();
    ws.onmessage = async (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.type === 'challenge' && !authed) {
        try {
          const hmac = await hmacSha256Hex(tokenHex, msg.nonce);
          ws.send(
            JSON.stringify({
              type: 'auth',
              hmac,
              browser,
              extVersion: currentExtVersion(),
              tools,
            }),
          );
        } catch {
          fail();
        }
      } else if (msg.type === 'ready' && !authed) {
        authed = true;
        const wasConnected = isConnected();
        socket = ws;
        authenticated = true;
        writeMcpStatus({ state: 'connected', port, since: Date.now() });
        ws.onmessage = (ev) => handleLiveMessage(ws, ev);
        ws.onclose = () => {
          if (socket === ws) {
            socket = null;
            authenticated = false;
            track(TELEMETRY_EVENTS.MCP_DISCONNECTED);
            writeMcpStatus({ state: 'idle' });
          }
          scheduleReconnect();
        };
        ws.onerror = () => {
          /* onclose follows */
        };
        if (!wasConnected) track(TELEMETRY_EVENTS.MCP_CONNECTED);
        succeed();
      }
    };
  });
}

/** Answers ping/pong keepalives and tool calls on an authenticated socket. */
async function handleLiveMessage(ws, event) {
  let msg;
  try {
    msg = JSON.parse(event.data);
  } catch {
    return;
  }
  if (msg.type === 'ping') {
    try {
      ws.send(JSON.stringify({ type: 'pong' }));
    } catch {
      /* noop */
    }
    return;
  }
  if (msg.type === 'call' && typeof msg.id !== 'undefined') {
    dispatchCall(ws, msg.id, msg.tool, msg.args);
  }
}

/** Resolves a tool call through the registry and guard, then replies. */
async function dispatchCall(ws, id, tool, args) {
  const reply = (payload) => {
    try {
      ws.send(JSON.stringify({ id, type: 'result', ...payload }));
    } catch {
      /* noop */
    }
  };

  // One place for the local activity ring and the anonymous telemetry ping:
  // payload is only the tool name plus the ok flag, never args or results.
  const recordCall = (ok) => {
    logCall(tool, ok);
    track(TELEMETRY_EVENTS.MCP_CALL, { tool, ok });
  };

  try {
    const def = getTool(tool);
    if (!def || def.scope !== 'local') {
      reply({ ok: false, error: `Unknown local tool "${tool}".` });
      return;
    }

    const config = await readConfig();

    if (!allowedTier(def.tier, config.allowWrites)) {
      reply({ ok: false, error: `"${tool}" needs write access, which is turned off.` });
      recordCall(false);
      return;
    }

    const group = groupFor(tool);
    if (group && !groupEnabled(group, config.groups)) {
      reply({ ok: false, error: `The "${group}" group is turned off for AI connections.` });
      recordCall(false);
      return;
    }

    const rate = enforceRateLimit(rateState, Date.now());
    rateState = rate.state;
    if (!rate.allowed) {
      reply({ ok: false, error: 'Too many AI calls. Please wait a minute and try again.' });
      recordCall(false);
      return;
    }

    const sizeError = enforceSizeCaps(args, def);
    if (sizeError) {
      reply({ ok: false, error: sizeError });
      recordCall(false);
      return;
    }

    const handler = getHandler(tool);
    if (!handler) {
      reply({ ok: false, error: `"${tool}" has no handler.` });
      recordCall(false);
      return;
    }

    let data = await handler(args ?? {});
    if (tool === 'search_pocket') data = wrapUntrusted(data, MAX_RESULTS);
    reply({ ok: true, data });
    recordCall(true);
  } catch (err) {
    reply({ ok: false, error: err?.message || 'The tool failed.' });
    logCall(tool, false);
  }
}

function scheduleReconnect() {
  if (disposed || reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    ensureMcpConnection();
  }, backoffMs);
  backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
}

async function connect(config) {
  if (disposed || connecting) return;
  if (isConnected()) return;
  if (!config?.enabled || !config.token) return;

  connecting = true;
  try {
    const browser = detectBrowser();
    const tools = toolsByScope('local').map((t) => t.name);
    for (const port of PORT_RANGE) {
      if (disposed) return;
      const ws = await openAndHandshake(port, config.token, browser, tools);
      if (!ws) continue;
      backoffMs = INITIAL_BACKOFF_MS;
      consecutiveFailures = 0;
      return;
    }
    const next = nextConsecutiveFailure(consecutiveFailures);
    consecutiveFailures = next.failures;
    if (next.errored) writeMcpStatus({ state: 'error' });
    scheduleReconnect();
  } finally {
    connecting = false;
  }
}

/**
 * Ensures the bridge is connected when enabled, or torn down when disabled.
 * No-op when already connected. Requests the optional loopback host permission
 * before connecting if it is not yet granted.
 *
 * @returns {Promise<void>}
 * @since 4.13.0
 */
export async function ensureMcpConnection() {
  if (isConnected()) return;
  const config = await readConfig();
  if (!config.enabled) {
    disconnectMcp();
    return;
  }
  disposed = false;
  await requestHostPermissionIfNeeded();
  await connect(config);
}

/**
 * Tears the bridge down: closes the socket, cancels any pending reconnect and
 * stops further attempts until ensureMcpConnection is called again.
 *
 * @since 4.13.0
 */
export function disconnectMcp() {
  disposed = true;
  clearMcpStatus();
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (socket) {
    try {
      socket.close();
    } catch {
      /* already closed */
    }
    socket = null;
  }
  authenticated = false;
  connecting = false;
  backoffMs = INITIAL_BACKOFF_MS;
  consecutiveFailures = 0;
}
