// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHmac } from 'node:crypto';

vi.mock('../../../app/utilities/telemetry/index.js', () => ({
  track: () => {},
  TELEMETRY_EVENTS: {},
}));

const TOKEN = 'ab'.repeat(32);
const OTHER = 'cd'.repeat(32);
const NONCE = '01'.repeat(16);

let store;
let sockets;
let bridgeToken; // what the fake bridge accepts
let holdReady; // when true the fake bridge does not answer the auth yet
let impostor; // when true it says ready without knowing the code
let inUse; // when true another browser already has it

const sign = (token, message) => createHmac('sha256', Buffer.from(token, 'hex')).update(message).digest('hex');

/** A bridge that answers like mcp/bridge/src/bridge.js, without a network. */
class FakeSocket {
  static OPEN = 1;

  constructor(url) {
    this.readyState = 0;
    this.sent = [];
    if (!url.endsWith(':47821')) {
      queueMicrotask(() => this.drop(1006));
      return;
    }
    sockets.push(this);
    queueMicrotask(() => {
      this.readyState = 1;
      this.receive({ type: 'challenge', nonce: NONCE });
    });
  }

  send(raw) {
    const msg = JSON.parse(raw);
    this.sent.push(msg);
    if (msg.type !== 'auth') return;
    if (msg.hmac !== sign(bridgeToken, `extension:47821:${NONCE}`)) {
      queueMicrotask(() => this.drop(4001, 'auth failed'));
    } else if (inUse && !msg.takeover) {
      queueMicrotask(() => this.drop(4002, 'in use'));
    } else if (!holdReady) {
      const proof = impostor ? undefined : sign(bridgeToken, `bridge:47821:${msg.nonce}`);
      queueMicrotask(() => this.receive({ type: 'ready', proof }));
    }
  }

  receive(msg) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }

  drop(code, reason = '') {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.onclose?.({ code, reason });
  }

  close() {
    this.drop(1000);
  }
}

const config = (patch = {}) => ({
  enabled: true,
  token: TOKEN,
  allowWrites: true,
  groups: { profiles: true },
  ...patch,
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const open = () => sockets.filter((s) => s.readyState === 1);
const status = () => store.um_mcp_status?.state;

let bridge;

beforeEach(async () => {
  store = { um_mcp: config() };
  sockets = [];
  bridgeToken = TOKEN;
  holdReady = false;
  impostor = false;
  inUse = false;
  globalThis.WebSocket = FakeSocket;
  globalThis.chrome = {
    storage: {
      local: {
        get: async (key) => ({ [key]: store[key] }),
        set: async (values) => Object.assign(store, values),
        remove: async (key) => delete store[key],
      },
    },
  };
  vi.resetModules();
  bridge = await import('../../../app/mcp/bridge.js');
  const { registerHandler } = await import('../../../app/mcp/registry.js');
  registerHandler('list_profiles', () => ['ok']);
});

afterEach(() => {
  bridge.disconnectMcp();
  delete globalThis.chrome;
});

const call = async (socket) => {
  socket.receive({ type: 'call', id: 1, tool: 'list_profiles', args: {} });
  await settle();
  return socket.sent.find((m) => m.type === 'result');
};

describe('the connection follows the settings', () => {
  it('closes when AI access is turned off while connected', async () => {
    await bridge.ensureMcpConnection();
    expect(open()).toHaveLength(1);

    store.um_mcp = config({ enabled: false });
    await bridge.ensureMcpConnection({ configChanged: true });

    expect(open()).toHaveLength(0);
  });

  it('closes when the pairing is forgotten', async () => {
    await bridge.ensureMcpConnection();

    store.um_mcp = config({ token: '' });
    await bridge.ensureMcpConnection({ configChanged: true });

    expect(open()).toHaveLength(0);
  });

  it('logs in again when the code changes', async () => {
    await bridge.ensureMcpConnection();
    const [first] = sockets;

    store.um_mcp = config({ token: OTHER });
    bridgeToken = OTHER;
    await bridge.ensureMcpConnection({ configChanged: true });

    expect(first.readyState).toBe(3);
    expect(open()).toHaveLength(1);
  });

  it('does not connect when turned off while the login is on its way', async () => {
    holdReady = true;
    const connecting = bridge.ensureMcpConnection();
    await settle();

    store.um_mcp = config({ enabled: false });
    await bridge.ensureMcpConnection({ configChanged: true });
    const { nonce } = sockets[0].sent.find((m) => m.type === 'auth');
    sockets[0].receive({ type: 'ready', proof: sign(TOKEN, `bridge:47821:${nonce}`) });
    await connecting;

    expect(open()).toHaveLength(0);
    expect(status()).toBeUndefined();
  });

  it('refuses a call that arrives after AI access was turned off', async () => {
    await bridge.ensureMcpConnection();
    store.um_mcp = config({ enabled: false });

    const reply = await call(sockets[0]);

    expect(reply.ok).toBe(false);
    expect(reply.error).toMatch(/turned off/);
  });
});

describe('what the bridge turns down', () => {
  it('says the code was refused, not that the bridge is missing', async () => {
    bridgeToken = OTHER;
    await bridge.ensureMcpConnection();
    expect(status()).toBe('refused');
  });

  it('treats a code that is not hex as refused', async () => {
    store.um_mcp = config({ token: 'not-a-code' });
    await bridge.ensureMcpConnection();
    expect(status()).toBe('refused');
  });
});

describe('a program that only poses as the bridge', () => {
  it('is not trusted when it cannot prove it knows the code', async () => {
    impostor = true;
    await bridge.ensureMcpConnection();

    expect(open()).toHaveLength(0);
    expect(status()).toBe('refused');
    expect(await call(sockets[0])).toBeUndefined();
  });
});

describe('a second paired browser', () => {
  const takeovers = () => sockets.map((s) => s.sent.find((m) => m.type === 'auth')?.takeover);

  it('asks to take over only when the person just changed the settings', async () => {
    await bridge.ensureMcpConnection();
    sockets[0].drop(4002, 'replaced');
    await settle();
    await bridge.ensureMcpConnection({ configChanged: true });

    expect(takeovers()).toEqual([false, true]);
  });

  it('waits when the bridge says twice that another browser has it', async () => {
    inUse = true;
    await bridge.ensureMcpConnection();
    expect(status()).toBeUndefined();
    await bridge.ensureMcpConnection();

    expect(open()).toHaveLength(0);
    expect(status()).toBe('replaced');
    await bridge.ensureMcpConnection(); // still held, so it does not knock again
    expect(sockets).toHaveLength(2);
  });

  it('gets in on the second knock when the old socket was its own', async () => {
    inUse = true;
    await bridge.ensureMcpConnection();
    inUse = false;
    await new Promise((resolve) => setTimeout(resolve, 1100));

    expect(open()).toHaveLength(1);
    expect(status()).toBe('connected');
  });

  it('is left alone instead of being pushed off again', async () => {
    await bridge.ensureMcpConnection();
    sockets[0].drop(4002, 'replaced');
    await settle();
    expect(status()).toBe('replaced');

    await bridge.ensureMcpConnection(); // the once-a-minute tick
    expect(open()).toHaveLength(0);
  });

  it('gives the bridge back when the person changes the settings here', async () => {
    await bridge.ensureMcpConnection();
    sockets[0].drop(4002, 'replaced');
    await settle();

    await bridge.ensureMcpConnection({ configChanged: true });
    expect(open()).toHaveLength(1);
  });

  it('is tried again once the hold has passed', async () => {
    store.um_mcp_status = { state: 'replaced', until: Date.now() - 1 };
    await bridge.ensureMcpConnection();
    expect(open()).toHaveLength(1);
  });
});
