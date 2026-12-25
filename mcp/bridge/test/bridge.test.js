// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createBridge } from '../src/bridge.js';
import { hmacHex } from '../src/hmac.js';
import { readState, writeState } from '../src/store.js';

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

/** What the extension sends back for a challenge, over the port it dialed. */
const MY_NONCE = 'ef'.repeat(16);
function authFor(challenge, extra = {}) {
  return JSON.stringify({
    type: 'auth',
    hmac: hmacHex(TOKEN, `extension:${port}:${challenge.nonce}`),
    nonce: MY_NONCE,
    ...extra,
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

    client.ws.send(authFor(challenge, { browser: 'chrome', extVersion: '4.13.0', tools: ['list_profiles'] }));

    const ready = await nextMessage(client, (m) => m.type === 'ready');
    expect(ready).toEqual({ type: 'ready', proof: hmacHex(TOKEN, `bridge:${port}:${MY_NONCE}`) });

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

/** Connects and logs in with the right token. */
async function pairedClient(extra) {
  const client = await connect();
  const challenge = await nextMessage(client, (m) => m.type === 'challenge');
  client.ws.send(authFor(challenge, extra));
  await nextMessage(client, (m) => m.type === 'ready');
  return client;
}

/** Answers the next forwarded call, so a dispatch resolves. */
async function answer(client, data) {
  const call = await nextMessage(client, (m) => m.type === 'call');
  client.ws.send(JSON.stringify({ id: call.id, type: 'result', ok: true, data }));
}

describe('other connections to the port', () => {
  it('keeps the paired browser when a stranger connects', async () => {
    const paired = await pairedClient();
    const stranger = await connect();
    await nextMessage(stranger, (m) => m.type === 'challenge');

    const forwarded = bridge.dispatch('list_profiles', {});
    await answer(paired, 'still here');

    expect(await forwarded).toEqual({ ok: true, data: 'still here' });
    stranger.ws.close();
    paired.ws.close();
  });

  it('replaces the old browser only once the new one has logged in', async () => {
    const first = await pairedClient();
    const code = closed(first);
    const unanswered = bridge.dispatch('list_profiles', {});
    const second = await pairedClient({ takeover: true });

    expect(await code).toBe(4002);
    expect((await unanswered).error).toBe(NO_EXTENSION);
    second.ws.close();
  });

  it('turns a second paired browser away unless it asks to take over', async () => {
    const paired = await pairedClient();
    const second = await connect();
    const challenge = await nextMessage(second, (m) => m.type === 'challenge');
    const code = closed(second);
    second.ws.send(authFor(challenge));

    expect(await code).toBe(4002);
    const forwarded = bridge.dispatch('list_profiles', {});
    await answer(paired, 'still mine');
    expect((await forwarded).data).toBe('still mine');
    paired.ws.close();
  });

  // What a program on another port gets when it passes the challenge along.
  it('refuses an answer made for another port', async () => {
    const client = await connect();
    const challenge = await nextMessage(client, (m) => m.type === 'challenge');
    const code = closed(client);
    client.ws.send(authFor(challenge, { hmac: hmacHex(TOKEN, `extension:${port + 1}:${challenge.nonce}`) }));

    expect(await code).toBe(4001);
  });

  it('refuses a login without the nonce to answer', async () => {
    const client = await connect();
    const challenge = await nextMessage(client, (m) => m.type === 'challenge');
    const code = closed(client);
    client.ws.send(authFor(challenge, { nonce: undefined }));

    expect(await code).toBe(4001);
  });

  it('survives messages that are JSON but not an object', async () => {
    const paired = await pairedClient();
    for (const junk of ['null', '5', '"x"', 'not json']) paired.ws.send(junk);

    const forwarded = bridge.dispatch('list_profiles', {});
    await answer(paired, 'alive');

    expect((await forwarded).data).toBe('alive');
    paired.ws.close();
  });
});

describe('start and stop', () => {
  it('drops a connection that never logs in', async () => {
    const quick = createBridge({ token: TOKEN, port: 0, authTimeoutMs: 50, logger: {} });
    await quick.start();
    const ws = new WebSocket(`ws://127.0.0.1:${quick.getPort()}`);
    const code = await new Promise((resolve) => ws.on('close', resolve));
    expect(code).toBe(4001);
    await quick.close();
  });

  it('records that it is gone, also with a stranger still connected', async () => {
    const other = createBridge({ token: TOKEN, port: 0, logger: {} });
    await other.start();
    writeState({ port: other.getPort(), connected: true });
    const ws = new WebSocket(`ws://127.0.0.1:${other.getPort()}`);
    await new Promise((resolve) => ws.on('open', resolve));

    await other.close();

    expect(readState()).toMatchObject({ port: null, connected: false });
  });
});
