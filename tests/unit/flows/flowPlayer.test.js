import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const { flowBarMock, mountBarMock } = vi.hoisted(() => {
  const flowBarMock = {
    setFailure: vi.fn(),
    setRunning: vi.fn(),
    setHandoff: vi.fn(),
    destroy: vi.fn(),
  };
  return { flowBarMock, mountBarMock: vi.fn(() => flowBarMock) };
});

vi.mock('../../../app/content/flowBar.js', () => ({
  mountBar: mountBarMock,
}));

import { playStep, installPlayer, evaluateCondition, loopInfo } from '../../../app/content/flowPlayer.js';

function stubRect(el, width = 100, height = 20, left = 10, top = 10) {
  el.getBoundingClientRect = () => ({
    width,
    height,
    left,
    top,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
  });
}

function byId(id) {
  return document.getElementById(id);
}

const origin = window.location.origin;

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('playStep', () => {
  it('refuses a step from another origin', async () => {
    document.body.innerHTML = '<button id="go">Go</button>';
    const result = await playStep(
      { type: 'click', origin: 'https://evil.example', target: { sel: [{ k: 'id', v: '#go' }] } },
      { waitMs: 0, settleMs: 0 },
    );
    expect(result).toEqual({ ok: false, reason: 'origin' });
  });

  it('clicks a button and fires the full pointer sequence', async () => {
    document.body.innerHTML = '<button id="go">Go</button>';
    const el = byId('go');
    stubRect(el);
    const events = [];
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      el.addEventListener(type, () => events.push(type));
    }
    const result = await playStep(
      { type: 'click', origin, target: { sel: [{ k: 'id', v: '#go' }] } },
      { waitMs: 100, settleMs: 0 },
    );
    expect(result).toEqual({ ok: true });
    expect(events).toEqual(['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
  });

  it('types into a React-style controlled input through the native setter', async () => {
    document.body.innerHTML = '<input id="email" />';
    const el = byId('email');
    stubRect(el);
    const seen = [];
    el.addEventListener('input', () => seen.push(el.value));
    // Simulate a controlled component that writes back through the tracker.
    el.addEventListener('change', () => seen.push(`change:${el.value}`));
    await playStep(
      {
        type: 'type',
        origin,
        value: 'nepal@example.com',
        target: { sel: [{ k: 'id', v: '#email' }] },
      },
      { waitMs: 100, settleMs: 0 },
    );
    expect(el.value).toBe('nepal@example.com');
    expect(seen).toEqual(['nepal@example.com', 'change:nepal@example.com']);
  });

  it('types into a contenteditable element', async () => {
    document.body.innerHTML = '<div id="note" contenteditable="true"></div>';
    const el = byId('note');
    stubRect(el);
    await playStep(
      { type: 'type', origin, value: 'hello', target: { sel: [{ k: 'id', v: '#note' }] } },
      { waitMs: 100, settleMs: 0 },
    );
    expect(el.textContent).toBe('hello');
  });

  it('selects an option', async () => {
    document.body.innerHTML = '<select id="pick"><option value="np">Nepal</option><option value="in">India</option></select>';
    const el = byId('pick');
    stubRect(el);
    const result = await playStep(
      { type: 'select', origin, value: 'in', target: { sel: [{ k: 'id', v: '#pick' }] } },
      { waitMs: 100, settleMs: 0 },
    );
    expect(result).toEqual({ ok: true });
    expect(el.value).toBe('in');
  });

  it('reports blocked when a select rejects the value', async () => {
    document.body.innerHTML = '<select id="pick"><option value="np">Nepal</option></select>';
    const el = byId('pick');
    stubRect(el);
    const result = await playStep(
      { type: 'select', origin, value: 'nowhere', target: { sel: [{ k: 'id', v: '#pick' }] } },
      { waitMs: 100, settleMs: 0 },
    );
    expect(result).toEqual({ ok: false, reason: 'blocked' });
  });

  it('checks a checkbox only when needed', async () => {
    document.body.innerHTML = '<input id="box" type="checkbox" />';
    const el = byId('box');
    stubRect(el);
    const first = await playStep(
      { type: 'check', origin, checked: true, target: { sel: [{ k: 'id', v: '#box' }] } },
      { waitMs: 100, settleMs: 0 },
    );
    expect(first).toEqual({ ok: true });
    expect(el.checked).toBe(true);

    // Already checked: no second toggle.
    const second = await playStep(
      { type: 'check', origin, checked: true, target: { sel: [{ k: 'id', v: '#box' }] } },
      { waitMs: 100, settleMs: 0 },
    );
    expect(second).toEqual({ ok: true });
    expect(el.checked).toBe(true);
  });

  it('reports blocked when a checkbox ignores the click', async () => {
    document.body.innerHTML = '<input id="box" type="checkbox" />';
    const el = byId('box');
    stubRect(el);
    el.addEventListener('click', (event) => event.preventDefault());
    // preventDefault on a checkbox click still toggles in jsdom, so force a
    // stubborn control instead.
    Object.defineProperty(el, 'checked', { get: () => false, set: () => {} });
    const result = await playStep(
      { type: 'check', origin, checked: true, target: { sel: [{ k: 'id', v: '#box' }] } },
      { waitMs: 100, settleMs: 0 },
    );
    expect(result).toEqual({ ok: false, reason: 'blocked' });
  });

  it('skips a missing optional step', async () => {
    const result = await playStep(
      {
        type: 'click',
        origin,
        optional: true,
        target: { sel: [{ k: 'id', v: '#gone' }] },
      },
      { waitMs: 30, settleMs: 0 },
    );
    expect(result).toEqual({ ok: true, skipped: true });
  });

  it('reports not_found for a missing required step', async () => {
    const result = await playStep(
      { type: 'click', origin, target: { sel: [{ k: 'id', v: '#gone' }] } },
      { waitMs: 30, settleMs: 0 },
    );
    expect(result).toEqual({ ok: false, reason: 'not_found' });
  });

  it('reports bad_selector when no candidate parses', async () => {
    const result = await playStep(
      { type: 'click', origin, target: { sel: [{ k: 'css', v: '>>bad' }] } },
      { waitMs: 30, settleMs: 0 },
    );
    expect(result).toEqual({ ok: false, reason: 'bad_selector' });
  });

  it('reports disabled controls', async () => {
    document.body.innerHTML = '<button id="go" disabled>Go</button>';
    stubRect(byId('go'));
    const result = await playStep(
      { type: 'click', origin, target: { sel: [{ k: 'id', v: '#go' }] } },
      { waitMs: 30, settleMs: 0 },
    );
    expect(result).toEqual({ ok: false, reason: 'disabled' });
  });

  it('reports covered controls', async () => {
    document.body.innerHTML = '<button id="go">Go</button><div id="overlay"></div>';
    stubRect(byId('go'));
    document.elementFromPoint = () => byId('overlay');
    const result = await playStep(
      { type: 'click', origin, target: { sel: [{ k: 'id', v: '#go' }] } },
      { waitMs: 30, settleMs: 0 },
    );
    expect(result).toEqual({ ok: false, reason: 'covered' });
  });

  it('presses Enter and submits the surrounding form', async () => {
    document.body.innerHTML = '<form id="f"><input id="q" /></form>';
    const input = byId('q');
    stubRect(input);
    let submitted = 0;
    const form = byId('f');
    form.requestSubmit = () => {
      submitted += 1;
    };
    const result = await playStep(
      { type: 'key', origin, key: 'Enter', target: { sel: [{ k: 'id', v: '#q' }] } },
      { waitMs: 100, settleMs: 0 },
    );
    expect(result).toEqual({ ok: true });
    expect(submitted).toBe(1);
  });

  it('waits for a delayed element', async () => {
    const resultPromise = playStep(
      { type: 'click', origin, target: { sel: [{ k: 'id', v: '#late' }] } },
      { waitMs: 500, settleMs: 0 },
    );
    setTimeout(() => {
      const button = document.createElement('button');
      button.id = 'late';
      button.textContent = 'Late';
      stubRect(button);
      document.body.appendChild(button);
    }, 60);
    expect(await resultPromise).toEqual({ ok: true });
  });

  it('treats a bare handoff step as a pause point', async () => {
    const bar = { setRunning: vi.fn(), setHandoff: vi.fn() };
    const result = await playStep(
      { type: 'handoff', origin, label: 'Enter your password' },
      { waitMs: 0, bar },
    );
    expect(result).toEqual({ ok: true, handoff: true });
    expect(bar.setHandoff).toHaveBeenCalledWith({ label: 'Enter your password' });
  });
});

describe('evaluateCondition and loopInfo', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('evaluates exists and absent', async () => {
    document.body.innerHTML = '<button id="go">Go</button>';
    stubRect(byId('go'));
    const t = { sel: [{ k: 'id', v: '#go' }], tag: 'button' };
    expect(await evaluateCondition({ kind: 'exists', target: t }, [], 0)).toBe(true);
    expect(
      await evaluateCondition({ kind: 'absent', target: { sel: [{ k: 'id', v: '#gone' }], tag: 'button' } }, [], 0),
    ).toBe(true);
  });

  it('compares text with the operators', async () => {
    document.body.innerHTML = '<span id="s">Balance is OK</span>';
    const el = byId('s');
    stubRect(el);
    const t = { sel: [{ k: 'id', v: '#s' }], tag: 'span' };
    expect(await evaluateCondition({ kind: 'text', target: t, op: 'contains', value: 'ok' }, [], 0)).toBe(true);
    expect(await evaluateCondition({ kind: 'text', target: t, op: 'equals', value: 'nope' }, [], 0)).toBe(false);
  });

  it('reads value as checked state for checkboxes', async () => {
    document.body.innerHTML = '<input id="box" type="checkbox" checked />';
    const el = byId('box');
    stubRect(el);
    const t = { sel: [{ k: 'id', v: '#box' }], tag: 'input' };
    expect(await evaluateCondition({ kind: 'value', target: t, op: 'equals', value: 'true' }, [], 0)).toBe(true);
    expect(await evaluateCondition({ kind: 'checked', target: t, checked: true }, [], 0)).toBe(true);
    expect(await evaluateCondition({ kind: 'checked', target: t, checked: false }, [], 0)).toBe(false);
  });

  it('returns false when a comparison target never appears', async () => {
    const t = { sel: [{ k: 'id', v: '#gone' }], tag: 'button' };
    expect(await evaluateCondition({ kind: 'text', target: t, op: 'equals', value: 'x' }, [], 30)).toBe(false);
  });

  it('loops over a repeating anchor', async () => {
    document.body.innerHTML =
      '<ul id="list"><li><button>Apply</button></li><li><button>Apply</button></li></ul>';
    for (const b of document.querySelectorAll('button')) stubRect(b);
    const anchor = { sel: [{ k: 'text', v: 'Apply', i: 0 }], tag: 'button' };
    expect(await loopInfo(anchor, [], 0)).toEqual({ count: 2, container: '#list > li' });
  });
});

describe('installPlayer', () => {
  let listener = null;

  beforeEach(() => {
    delete window.__umFlowPlay;
    flowBarMock.setFailure.mockClear();
    flowBarMock.setRunning.mockClear();
    flowBarMock.setHandoff.mockClear();
    flowBarMock.destroy.mockClear();
    mountBarMock.mockClear();
    listener = null;
    globalThis.chrome = {
      runtime: {
        id: 'test-id',
        sendMessage: vi.fn(),
        onMessage: { addListener: (fn) => { listener = fn; } },
      },
    };
  });

  afterEach(() => {
    delete globalThis.chrome;
    delete window.__umFlowPlay;
  });

  it('mounts a run bar and shows Finished when the run succeeds', () => {
    installPlayer();
    expect(mountBarMock).toHaveBeenCalledTimes(1);
    expect(typeof listener).toBe('function');
    listener({ type: 'um_flow_done', ok: true });
    expect(flowBarMock.setFailure).toHaveBeenCalledWith({ text: 'Finished' });
  });

  it('shows Stopped when the run is stopped', () => {
    installPlayer();
    listener({ type: 'um_flow_done', ok: false });
    expect(flowBarMock.setFailure).toHaveBeenCalledWith({ text: 'Stopped' });
  });

  it('ignores messages that are not flow-done', () => {
    installPlayer();
    listener({ type: 'um_flow_stop' });
    listener({ type: 'unrelated' });
    expect(flowBarMock.setFailure).not.toHaveBeenCalled();
  });
});
