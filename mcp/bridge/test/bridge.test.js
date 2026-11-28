// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createBridge } from '../src/bridge.js';
import { hmacHex } from '../src/hmac.js';

const TOKEN = randomBytes(32).toString('hex');
const NO_EXTENSION =
  'Open a new tab in your browser and turn on AI connections.';

let bridge;
let dir;
let port;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'um-mcp-bridge-'));
  process.env.UM_MCP_DIR = dir;
  bridge = createBridge({ token: TOKEN, port: 0 });
  await bridge.start();
  port = bridge.getPort();
});

afterAll(async () => {
  await bridge.close();
  delete process.env.UM_MCP_DIR;
  rmSync(dir, { recursive: true, force: true });
});

function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    const inbox = [];
    ws.on('message', (data) => inbox.push(JSON.parse(data.toString())));
    ws.on('open', () => resolve({ ws, inbox }));
    ws.on('error', reject);
  });
}

function nextMessage(client, predicate, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      const idx = client.inbox.findIndex((m) => predicate(m));
      if (idx !== -1) {
        clearInterval(timer);
        resolve(client.inbox.splice(idx, 1)[0]);
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error('timed out waiting for a message'));
      }
    }, 5);
  });
}

function closed(client) {
  return new Promise((resolve) => client.ws.on('close', (code) => resolve(code)));
}

describe('bridge handshake and forwarding', () => {
  it('challenges, authenticates and forwards a list_profiles call', async () => {
    const client = await connect();

    const challenge = await nextMessage(client, (m) => m.type === 'challenge');
    expect(challenge.nonce).toMatch(/^[0-9a-f]{32}$/);

    client.ws.send(
      JSON.stringify({
        type: 'auth',
        hmac: hmacHex(TOKEN, challenge.nonce),
        browser: 'chrome',
        extVersion: '4.13.0',
        tools: ['list_profiles'],
      }),
    );

    const ready = await nextMessage(client, (m) => m.type === 'ready');
    expect(ready).toEqual({ type: 'ready' });

    const forwarded = bridge.dispatch('list_profiles', {});
    const call = await nextMessage(client, (m) => m.type === 'call');
    expect(call.type).toBe('call');
    expect(call.tool).toBe('list_profiles');
    expect(call.args).toEqual({});

    client.ws.send(
      JSON.stringify({
        id: call.id,
        type: 'result',
        ok: true,
        data: { profiles: [{ name: 'Work' }] },
      }),
    );

    const result = await forwarded;
    expect(result).toEqual({ ok: true, data: { profiles: [{ name: 'Work' }] } });

    client.ws.close();
  });

  it('closes the socket on a wrong HMAC', async () => {
    const client = await connect();
    const challenge = await nextMessage(client, (m) => m.type === 'challenge');
    const closeCode = closed(client);

    client.ws.send(
      JSON.stringify({
        type: 'auth',
        hmac: randomBytes(32).toString('hex'),
        browser: 'chrome',
        extVersion: '4.13.0',
        tools: [],
      }),
    );

    expect(await closeCode).toBe(4001);
  });

  it('rejects a call when no extension is connected', async () => {
    const result = await bridge.dispatch('list_profiles', {});
    expect(result.ok).toBe(false);
    expect(result.error).toBe(NO_EXTENSION);
  });
});
