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
  EXT_VERSION,
  MAX_RESULTS,
  REPLACED_HOLD_MS,
  CLOSE_AUTH,
  CLOSE_REPLACED,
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
let token = ''; // what the live socket, or the attempt under way, was opened with
let generation = 0; // goes up on every teardown, so an older attempt gives up
let knocked = false; // the bridge said "in use" once and gets one more try

/** What openAndHandshake resolves when the pairing code is turned down, by either side. */
const REFUSED = 'refused';
/** And when another paired browser has the bridge. */
const BUSY = 'busy';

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

/**
 * HMAC-SHA256 of a message (UTF-8 bytes) keyed by the token decoded from hex,
 * emitted as a hex string. Mirrors the bridge's hmacHex (mcp/bridge/src/hmac.js).
 *
 * @param {string} tokenHex
 * @param {string} message
 * @returns {Promise<string>}
 * @since 4.13.0
 */
async function hmacSha256Hex(tokenHex, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    hexToBytes(tokenHex),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return bytesToHex(new Uint8Array(signature));
}

/**
 * Opens a socket to one port, completes the handshake and resolves the live
 * socket. Both ends prove they know the pairing code, each over the port it
 * sees: a program without the code is not trusted and one on another port
 * cannot pass the answers along. Resolves REFUSED when the code is turned down,
 * BUSY when another browser has the bridge, and null when the port is closed,
 * the handshake fails or the connect timeout elapses.
 *
 * @param {number} port
 * @param {string} tokenHex
 * @param {'chrome'|'firefox'} browser
 * @param {string[]} tools
 * @param {boolean} takeover true to take the bridge from another browser
 * @returns {Promise<WebSocket|'refused'|'busy'|null>}
 */
function openAndHandshake(port, tokenHex, browser, tools, takeover) {
  const mine = generation;
  return new Promise((resolve) => {
    let ws;
    let settled = false;

    const fail = (result = null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        /* already closed */
      }
      resolve(result);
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
    let proof = ''; // what the bridge has to answer with

    ws.onopen = () => {
      /* wait for the challenge */
    };
    ws.onerror = () => fail();
    ws.onclose = (event) => {
      if (event?.code === CLOSE_REPLACED) fail(BUSY);
      else fail(event?.code === CLOSE_AUTH && event.reason === 'auth failed' ? REFUSED : null);
    };
    ws.onmessage = async (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.type === 'challenge' && !authed) {
        try {
          const nonce = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
          const hmac = await hmacSha256Hex(tokenHex, `extension:${port}:${msg.nonce}`);
          proof = await hmacSha256Hex(tokenHex, `bridge:${port}:${nonce}`);
          ws.send(
            JSON.stringify({
              type: 'auth',
              hmac,
              nonce,
              takeover,
              browser,
              extVersion: currentExtVersion(),
              tools,
            }),
          );
        } catch {
          fail(REFUSED); // the saved code is not one the bridge could have made
        }
      } else if (msg.type === 'ready' && !authed) {
        if (!proof || msg.proof !== proof) {
          fail(REFUSED); // whatever holds this port does not know the code
          return;
        }
        if (mine !== generation) {
          fail(); // turned off or paired again while this was on its way
          return;
        }
        authed = true;
        const wasConnected = isConnected();
        socket = ws;
        authenticated = true;
        writeMcpStatus({ state: 'connected', port, since: Date.now() });
        ws.onmessage = (ev) => handleLiveMessage(ws, ev);
        ws.onclose = (event) => {
          if (socket !== ws) return; // closed by us, or a newer one took its place
          socket = null;
          authenticated = false;
          track(TELEMETRY_EVENTS.MCP_DISCONNECTED);
          if (event?.code === CLOSE_REPLACED) {
            // Another paired browser took over. Taking it straight back would
            // only make the two push each other off, so leave it for a while.
            writeMcpStatus({ state: 'replaced', until: Date.now() + REPLACED_HOLD_MS });
            return;
          }
          writeMcpStatus({ state: 'idle' });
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

    // The settings decide every call, not only the moment of connecting.
    if (ws !== socket || !config.enabled || config.token !== token) {
      reply({ ok: false, error: 'AI access is turned off in this browser.' });
      return;
    }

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

async function connect(config, takeover) {
  if (disposed || connecting) return;
  if (isConnected()) return;

  const mine = generation;
  token = config.token;
  connecting = true;
  try {
    const browser = detectBrowser();
    const tools = toolsByScope('local').map((t) => t.name);
    let refused = false;
    let busy = false;
    for (const port of PORT_RANGE) {
      if (mine !== generation) return;
      const ws = await openAndHandshake(port, config.token, browser, tools, takeover);
      if (ws === REFUSED) refused = true;
      else if (ws === BUSY) busy = true;
      if (!ws || ws === REFUSED || ws === BUSY) continue;
      backoffMs = INITIAL_BACKOFF_MS;
      consecutiveFailures = 0;
      knocked = false;
      return;
    }
    if (mine !== generation) return;
    if (busy) {
      // After a reload it can be our own old socket the bridge has not seen close.
      if (knocked) writeMcpStatus({ state: 'replaced', until: Date.now() + REPLACED_HOLD_MS });
      else scheduleReconnect();
      knocked = !knocked;
      return;
    }
    knocked = false;
    const next = nextConsecutiveFailure(consecutiveFailures);
    consecutiveFailures = next.failures;
    if (refused) writeMcpStatus({ state: 'refused' });
    else if (next.errored) writeMcpStatus({ state: 'error' });
    scheduleReconnect();
  } finally {
    if (mine === generation) connecting = false;
  }
}

/** True while this browser is leaving the bridge to the one that replaced it. */
async function isHeldBack() {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEYS.MCP_STATUS);
    const status = stored?.[STORAGE_KEYS.MCP_STATUS];
    return status?.state === 'replaced' && Date.now() < status.until;
  } catch {
    return false;
  }
}

/**
 * Brings the connection in line with the settings: up when enabled and paired,
 * down when turned off or forgotten, and opened again when the pairing code
 * changed. The loopback origin is covered by the required `<all_urls>` host
 * permission, so there is no separate permission to request.
 *
 * @param {{ configChanged?: boolean }} [options] true when the person just
 *   changed the settings, which also takes the bridge back from another browser
 * @returns {Promise<void>}
 * @since 4.13.0
 */
export async function ensureMcpConnection({ configChanged = false } = {}) {
  const config = await readConfig();
  if (!config.enabled || !config.token) {
    disconnectMcp();
    return;
  }
  if (token && token !== config.token) disconnectMcp(); // paired again
  if (isConnected()) return;
  if (!configChanged && (await isHeldBack())) return;
  disposed = false;
  await connect(config, configChanged);
}

/**
 * Tears the bridge down: closes the socket, cancels any pending reconnect and
 * stops further attempts until ensureMcpConnection is called again.
 *
 * @since 4.13.0
 */
export function disconnectMcp() {
  disposed = true;
  generation += 1;
  token = '';
  knocked = false;
  clearMcpStatus();
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (socket) {
    const closing = socket;
    socket = null;
    try {
      closing.close();
    } catch {
      /* already closed */
    }
  }
  authenticated = false;
  connecting = false;
  backoffMs = INITIAL_BACKOFF_MS;
  consecutiveFailures = 0;
}
