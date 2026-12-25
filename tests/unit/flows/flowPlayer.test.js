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

describe('playStep: select on native and custom comboboxes', () => {
  const originalRect = Element.prototype.getBoundingClientRect;

  beforeEach(() => {
    // jsdom has no layout: give every element a box, and hide Select2's native select (1px).
    Element.prototype.getBoundingClientRect = function rect() {
      const tiny = this.classList?.contains('select2-hidden-accessible');
      const w = tiny ? 1 : 120;
      const h = tiny ? 1 : 24;
      return { width: w, height: h, left: 10, top: 10, right: 10 + w, bottom: 10 + h, x: 10, y: 10 };
    };
  });
  afterEach(() => {
    Element.prototype.getBoundingClientRect = originalRect;
  });

  /** A Select2-like widget: opens on mousedown, picks on mouseup, optional search box. */
  function mountSelect2({ withSearch = false, options = ['NABIL BANK (11200)', 'NIC ASIA (11300)', 'GLOBAL IME (13200)'] } = {}) {
    document.body.innerHTML = `
      <select id="dp" class="select2-hidden-accessible">
        <option value="">Select DP</option>
        ${options.map((o, i) => `<option value="${10000 + i}">${o}</option>`).join('')}
      </select>
      <span id="dpbox" class="select2-selection" role="combobox">Select DP</span>`;
    const opener = document.getElementById('dpbox');
    const native = document.getElementById('dp');
    let dropdown = null;

    const close = () => {
      dropdown?.remove();
      dropdown = null;
    };
    const renderOptions = (filter = '') => {
      const items = options.filter((o) => o.toLowerCase().includes(filter.toLowerCase()));
      dropdown.querySelector('ul').innerHTML = items
        .map((o) => `<li class="select2-results__option" role="treeitem">${o}</li>`)
        .join('');
      dropdown.querySelectorAll('li').forEach((li) => {
        li.addEventListener('mouseup', () => {
          opener.textContent = li.textContent;
          const match = Array.from(native.options).find((x) => x.textContent === li.textContent);
          if (match) native.value = match.value;
          native.dispatchEvent(new Event('change', { bubbles: true }));
          close();
        });
      });
    };
    opener.addEventListener('mousedown', () => {
      if (dropdown) return;
      dropdown = document.createElement('span');
      dropdown.innerHTML = `${withSearch ? '<input class="select2-search__field" />' : ''}<ul></ul>`;
      document.body.appendChild(dropdown);
      if (withSearch) {
        // Long lists render nothing until you type.
        const search = dropdown.querySelector('input');
        search.addEventListener('input', () => renderOptions(search.value));
      } else {
        renderOptions();
      }
    });
    return { opener, native, isOpen: () => Boolean(dropdown) };
  }

  const comboStep = (value) => ({
    type: 'select',
    origin,
    label: 'Choose DP',
    target: { sel: [{ k: 'id', v: '#dpbox' }] },
    value,
  });

  it('opens a custom combobox, clicks the option by its text and checks the result', async () => {
    const { opener } = mountSelect2();
    const result = await playStep(comboStep('NIC ASIA (11300)'), { waitMs: 800, settleMs: 0 });
    expect(result).toEqual({ ok: true });
    expect(opener.textContent).toBe('NIC ASIA (11300)');
  });

  it('matches an option that contains the saved text, such as a DP number', async () => {
    const { opener } = mountSelect2();
    const result = await playStep(comboStep('13200'), { waitMs: 800, settleMs: 0 });
    expect(result.ok).toBe(true);
    expect(opener.textContent).toBe('GLOBAL IME (13200)');
  });

  it('types into the dropdown search when the list stays empty until you type', async () => {
    const { opener } = mountSelect2({ withSearch: true });
    const result = await playStep(comboStep('11200'), { waitMs: 3000, settleMs: 0 });
    expect(result.ok).toBe(true);
    expect(opener.textContent).toBe('NABIL BANK (11200)');
  });

  it('does nothing when the combobox already shows the wanted text', async () => {
    const { opener, isOpen } = mountSelect2();
    opener.textContent = 'NIC ASIA (11300)';
    const result = await playStep(comboStep('11300'), { waitMs: 300, settleMs: 0 });
    expect(result.ok).toBe(true);
    expect(isOpen()).toBe(false);
  });

  it('fails with not_found when no option matches', async () => {
    mountSelect2();
    const result = await playStep(comboStep('99999'), { waitMs: 300, settleMs: 0 });
    expect(result).toEqual({ ok: false, reason: 'not_found' });
  });

  it('drives the visible widget when an older recording targeted the hidden native select', async () => {
    const { opener } = mountSelect2();
    const step = {
      type: 'select',
      origin,
      label: 'Choose DP',
      target: { sel: [{ k: 'id', v: '#dp' }] },
      value: '10002', // the native option value; the option text is what the widget shows
    };
    const result = await playStep(step, { waitMs: 800, settleMs: 0 });
    expect(result.ok).toBe(true);
    expect(opener.textContent).toBe('GLOBAL IME (13200)');
  });

  it('still sets a plain visible native select by value, then by option text', async () => {
    document.body.innerHTML =
      '<select id="plain"><option value="a">Alpha</option><option value="b">Beta</option></select>';
    const sel = byId('plain');
    const byValue = await playStep(
      { type: 'select', origin, target: { sel: [{ k: 'id', v: '#plain' }] }, value: 'b' },
      { waitMs: 100, settleMs: 0 },
    );
    expect(byValue.ok).toBe(true);
    expect(sel.value).toBe('b');
    const byText = await playStep(
      { type: 'select', origin, target: { sel: [{ k: 'id', v: '#plain' }] }, value: 'Alpha' },
      { waitMs: 100, settleMs: 0 },
    );
    expect(byText.ok).toBe(true);
    expect(sel.value).toBe('a');
  });
});

describe('waiting for a target', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('looks at a busy page once per interval, however often it changes', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="noise"></div>';
    const walks = vi.spyOn(document, 'querySelectorAll');
    const run = playStep(
      { type: 'click', origin, target: { sel: [{ k: 'id', v: '#late' }] } },
      { waitMs: 5000, settleMs: 0 },
    );
    for (let i = 0; i < 50; i += 1) {
      byId('noise').setAttribute('class', `c${i}`);
      await vi.advanceTimersByTimeAsync(10);
    }
    expect(walks.mock.calls.filter(([selector]) => selector === '*').length).toBeLessThanOrEqual(7);

    document.body.insertAdjacentHTML('beforeend', '<button id="late">Go</button>');
    stubRect(byId('late'));
    await vi.advanceTimersByTimeAsync(1000);
    expect((await run).ok).toBe(true);
  });
});

describe('playStep: stopping and saying it is about to act', () => {
  const step = (id) => ({ type: 'click', origin, target: { sel: [{ k: 'id', v: `#${id}` }] } });

  function button() {
    document.body.innerHTML = '<button id="go">Go</button>';
    const el = byId('go');
    stubRect(el);
    const clicked = vi.fn();
    el.addEventListener('click', clicked);
    return clicked;
  }

  it('never acts on a target that shows up after the run was stopped', async () => {
    const abort = new AbortController();
    const result = playStep(step('late'), { waitMs: 500, settleMs: 0, signal: abort.signal });
    abort.abort();
    const late = document.createElement('button');
    late.id = 'late';
    stubRect(late);
    const clicked = vi.fn();
    late.addEventListener('click', clicked);
    document.body.appendChild(late);

    expect(await result).toEqual({ ok: false, reason: 'stopped' });
    expect(clicked).not.toHaveBeenCalled();
  });

  it('asks right before it acts and only when there is something to act on', async () => {
    const clicked = button();
    const acting = vi.fn(async () => {
      expect(clicked).not.toHaveBeenCalled();
      return true;
    });
    await playStep(step('gone'), { waitMs: 30, settleMs: 0, acting });
    expect(acting).not.toHaveBeenCalled();

    expect(await playStep(step('go'), { waitMs: 30, settleMs: 0, acting })).toEqual({ ok: true });
    expect(acting).toHaveBeenCalledTimes(1);
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('does not act when the run says no', async () => {
    const clicked = button();
    const result = await playStep(step('go'), { waitMs: 30, settleMs: 0, acting: async () => false });
    expect(result).toEqual({ ok: false, reason: 'stopped' });
    expect(clicked).not.toHaveBeenCalled();
  });

  it('does not send a form for Enter in a text area', async () => {
    document.body.innerHTML = '<form id="f"><textarea id="t"></textarea></form>';
    stubRect(byId('t'));
    byId('f').requestSubmit = vi.fn();
    await playStep(
      { type: 'key', origin, key: 'Enter', target: { sel: [{ k: 'id', v: '#t' }] } },
      { waitMs: 100, settleMs: 0 },
    );
    expect(byId('f').requestSubmit).not.toHaveBeenCalled();
  });

  it('acts no more on a page that was told the run ended early', async () => {
    let listener;
    delete window.__umFlowPlay;
    globalThis.chrome = {
      runtime: {
        id: 'test-id',
        sendMessage: vi.fn((_message, respond) => respond({ ok: true })),
        onMessage: { addListener: (fn) => { listener = fn; } },
      },
    };
    const clicked = button();
    installPlayer();
    listener({ type: 'um_flow_done', ok: false });

    expect(await window.__umFlowPlay(step('go'), { waitMs: 30, settleMs: 0 })).toEqual({ ok: false, reason: 'stopped' });
    expect(clicked).not.toHaveBeenCalled();
    delete globalThis.chrome;
    delete window.__umFlowPlay;
  });
});
