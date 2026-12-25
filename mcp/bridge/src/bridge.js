/**
 * The bridge WebSocket server and extension pairing handshake.
 *
 * Listens on 127.0.0.1 only, challenges each connecting extension with a
 * random nonce, verifies the HMAC-SHA256 of that nonce against the stored
 * token in constant time and then forwards MCP tool calls to the connected
 * extension. A ping every PING_INTERVAL_MS detects a dead connection.
 *
 * @since 4.13.0
 */
import { createServer as createTcpServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { hmacHex, safeEqualHex } from './hmac.js';
import { readState, writeState } from './store.js';
import {
  PORT_RANGE,
  PING_INTERVAL_MS,
  CALL_TIMEOUT_MS,
  AUTH_TIMEOUT_MS,
  NO_EXTENSION_MESSAGE,
  isLoopbackHost,
  isAllowedOrigin,
} from './config.js';

/**
 * Probes whether `port` is free on 127.0.0.1.
 *
 * @param {number} port
 * @returns {Promise<boolean>}
 * @since 4.13.0
 */
function isPortFree(port) {
  return new Promise((resolve) => {
    const probe = createTcpServer();
    probe.once('error', () => resolve(false));
    probe.once('listening', () => probe.close(() => resolve(true)));
    probe.listen(port, '127.0.0.1');
  });
}

/**
 * Returns the first free port in PORT_RANGE, or throws when all are taken.
 *
 * @returns {Promise<number>}
 * @since 4.13.0
 */
async function findFreePort() {
  for (const candidate of PORT_RANGE) {
    if (await isPortFree(candidate)) return candidate;
  }
  throw new Error(`No free port in range ${PORT_RANGE.join(', ')}.`);
}

/**
 * Creates a bridge bound to 127.0.0.1.
 *
 * @param {{ token?: string, port?: number, logger?: { info?: Function, error?: Function }, authTimeoutMs?: number }} [options]
 * @returns {{
 *   start: () => Promise<void>,
 *   close: () => Promise<void>,
 *   dispatch: (tool: string, args: object) => Promise<{ ok: boolean, data?: unknown, error?: string }>,
 *   status: () => object,
 *   getPort: () => number|null,
 * }}
 * @since 4.13.0
 */
export function createBridge({ token = '', port, logger = console, authTimeoutMs = AUTH_TIMEOUT_MS } = {}) {
  let wss = null;
  let connection = null;
  let pingTimer = null;
  let nextId = 1;
  let boundPort = null;

  const log = typeof logger?.info === 'function' ? logger.info.bind(logger) : () => {};
  const logError = typeof logger?.error === 'function' ? logger.error.bind(logger) : () => {};

  const send = (socket, message) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  };

  const persistState = (patch) => {
    try {
      writeState(patch);
    } catch (err) {
      logError(err);
    }
  };

  const onMessage = (conn, raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    // "null" or a bare number is valid JSON and must not take the bridge down.
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'auth' && !conn.authenticated) {
      // Both digests name the port, so a program on another port cannot pass them along.
      const expected = hmacHex(token, `extension:${boundPort}:${conn.nonce}`);
      if (typeof msg.nonce !== 'string' || !safeEqualHex(expected, msg.hmac)) {
        conn.socket.close(4001, 'auth failed');
        return;
      }
      // One extension at a time. A second one takes over only when its owner just
      // changed the settings there, so two paired browsers do not push each other off.
      const live = connection && connection !== conn && connection.socket.readyState === WebSocket.OPEN;
      if (live && msg.takeover !== true) {
        conn.socket.close(4002, 'in use');
        return;
      }
      conn.authenticated = true;
      clearTimeout(conn.authTimer);
      if (live) connection.socket.close(4002, 'replaced');
      connection = conn;
      conn.browser = msg.browser === 'firefox' ? 'firefox' : 'chrome';
      conn.extVersion = msg.extVersion;
      conn.awaitingPong = false;
      const now = new Date().toISOString();
      persistState({
        browser: conn.browser,
        extVersion: conn.extVersion,
        pairedAt: now,
        connected: true,
        connectedAt: now,
      });
      send(conn.socket, { type: 'ready', proof: hmacHex(token, `bridge:${boundPort}:${msg.nonce}`) });
      log('extension authenticated:', conn.browser, conn.extVersion);
      return;
    }

    if (msg.type === 'pong') {
      conn.awaitingPong = false;
      return;
    }

    if (msg.type === 'result') {
      const pending = conn.pending.get(msg.id);
      if (pending) {
        conn.pending.delete(msg.id);
        if (msg.ok) pending.resolve({ ok: true, data: msg.data });
        else pending.resolve({ ok: false, error: msg.error || 'Unknown error.' });
      }
    }
  };

  const onClose = (conn) => {
    clearTimeout(conn.authTimer);
    for (const pending of conn.pending.values()) {
      pending.resolve({ ok: false, error: NO_EXTENSION_MESSAGE });
    }
    conn.pending.clear();
    if (connection !== conn) return;
    connection = null;
    persistState({ connected: false });
    log('extension disconnected');
  };

  const onConnection = (socket, req) => {
    const host = req?.headers?.host || '';
    if (!isLoopbackHost(host)) {
      socket.close(4003, 'loopback only');
      return;
    }
    const origin = req?.headers?.origin;
    if (origin && !isAllowedOrigin(origin)) {
      socket.close(4003, 'origin not allowed');
      return;
    }

    const conn = {
      socket,
      nonce: randomBytes(16).toString('hex'),
      authenticated: false,
      browser: null,
      extVersion: null,
      awaitingPong: false,
      pending: new Map(),
      authTimer: setTimeout(() => socket.close(4001, 'auth timeout'), authTimeoutMs),
    };

    socket.on('message', (raw) => onMessage(conn, raw));
    socket.on('close', () => onClose(conn));
    socket.on('error', () => {});

    send(socket, { type: 'challenge', nonce: conn.nonce });
  };

  const ping = () => {
    if (!connection || connection.socket.readyState !== WebSocket.OPEN) return;
    if (connection.awaitingPong) {
      connection.socket.close(4001, 'ping timeout');
      return;
    }
    connection.awaitingPong = true;
    send(connection.socket, { type: 'ping' });
  };

  const start = async () => {
    const chosenPort = port !== undefined ? port : await findFreePort();
    await new Promise((resolve, reject) => {
      const server = new WebSocketServer({ host: '127.0.0.1', port: chosenPort }, () => {
        boundPort = server.address().port;
        resolve();
      });
      server.on('connection', onConnection);
      server.on('error', reject);
      wss = server;
    });
    pingTimer = setInterval(ping, PING_INTERVAL_MS);
    if (pingTimer.unref) pingTimer.unref();
  };

  const close = async () => {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    const live = connection;
    connection = null;
    if (wss) {
      // The server only finishes closing once every socket is gone.
      for (const client of wss.clients) {
        if (client === live?.socket) client.close();
        else client.terminate();
      }
      await new Promise((resolve) => wss.close(() => resolve()));
      wss = null;
      // So `status` does not report a bridge that is no longer there.
      if (readState()?.port === boundPort) persistState({ connected: false, port: null });
      else if (live) persistState({ connected: false });
    }
  };

  const dispatch = async (tool, args) => {
    const conn = connection;
    if (!conn || !conn.authenticated || conn.socket.readyState !== WebSocket.OPEN) {
      return { ok: false, error: NO_EXTENSION_MESSAGE };
    }
    const id = nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        conn.pending.delete(id);
        resolve({ ok: false, error: 'The browser did not answer in time.' });
      }, CALL_TIMEOUT_MS);
      conn.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
      });
      send(conn.socket, { id, type: 'call', tool, args: args ?? {} });
    });
  };

  const status = () => ({
    paired: connection?.authenticated ?? false,
    browser: connection?.browser ?? null,
    extVersion: connection?.extVersion ?? null,
    port: boundPort,
  });

  return { start, close, dispatch, status, getPort: () => boundPort };
}
