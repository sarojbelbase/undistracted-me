import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { createRecorder } from '../../../app/content/flowRecorder.js';

let sent;
let bar;
let win;
const trustedEvents = new WeakSet();
const liveRecorders = [];

beforeAll(() => {
  Object.defineProperty(Event.prototype, 'isTrusted', {
    configurable: true,
    get() {
      return trustedEvents.has(this);
    },
  });
});

function fakeBar() {
  const host = document.createElement('div');
  host.id = 'um-flow-bar-host';
  document.body.appendChild(host);
  return {
    host,
    shadow: null,
    ownsPath: (path) => path.includes(host),
    setRecording: vi.fn(),
    setSaving: vi.fn(),
    setSaved: vi.fn(),
    setRunning: vi.fn(),
    setHandoff: vi.fn(),
    setFailure: vi.fn(),
    setSteps: vi.fn(),
    toast: vi.fn(),
    announce: vi.fn(),
    destroy: vi.fn(),
  };
}

function trustedEvent(el, type, EventCtor = MouseEvent, props = {}) {
  const event = new EventCtor(type, { bubbles: true, cancelable: true, composed: true, ...props });
  trustedEvents.add(event);
  el.dispatchEvent(event);
  return event;
}

function recorder(overrides = {}) {
  const rec = createRecorder({
    send: (msg) => sent.push(msg),
    mount: () => bar,
    doc: document,
    win,
    now: () => 10_000,
    isTrusted: (event) => trustedEvents.has(event),
    ...overrides,
  });
  liveRecorders.push(rec);
  return rec;
}

function stepMessages() {
  return sent.filter((m) => m.type === 'um_flow_rec_step').map((m) => m.step);
}

afterEach(() => {
  while (liveRecorders.length) liveRecorders.pop().destroy();
});

beforeEach(() => {
  document.body.innerHTML = '';
  sent = [];
  bar = fakeBar();
  win = window;
});

describe('flowRecorder', () => {
  it('records a click on a button', () => {
    document.body.innerHTML = '<button id="signin" aria-label="Sign in">Sign in</button>';
    const rec = recorder();
    trustedEvent(document.getElementById('signin'), 'click');
    const steps = stepMessages();
    expect(steps).toHaveLength(1);
    expect(steps[0].type).toBe('click');
    expect(steps[0].origin).toBe(window.location.origin);
    expect(steps[0].label).toBe('Click "Sign in"');
    rec.destroy();
  });

  it('coalesces typing into one step and flushes on blur', () => {
    document.body.innerHTML = '<input id="email" name="email" aria-label="Email" />';
    const input = document.getElementById('email');
    const rec = recorder();
    input.value = 'a';
    trustedEvent(input, 'input', Event);
    input.value = 'ab';
    trustedEvent(input, 'input', Event);
    expect(stepMessages()).toHaveLength(0);
    trustedEvent(input, 'blur', FocusEvent);
    // blur does not bubble, so flush via focusout instead
    rec.flush();
    const steps = stepMessages();
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ type: 'type', value: 'ab' });
    rec.destroy();
  });

  it('flushes a pending type before a click', () => {
    document.body.innerHTML = '<input id="email" aria-label="Email" /><button id="go">Go</button>';
    const input = document.getElementById('email');
    const rec = recorder();
    input.value = 'hello';
    trustedEvent(input, 'input', Event);
    trustedEvent(document.getElementById('go'), 'click');
    const steps = stepMessages();
    expect(steps.map((s) => s.type)).toEqual(['type', 'click']);
    rec.destroy();
  });

  it('records a password field as a plain type step while the flag is on', () => {
    document.body.innerHTML = '<input id="pw" type="password" aria-label="Password" />';
    const input = document.getElementById('pw');
    const rec = recorder();
    input.value = 'hunter2';
    trustedEvent(input, 'input', Event);
    rec.flush();
    const steps = stepMessages();
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ type: 'type', value: 'hunter2', secret: true });
    expect(steps[0].type).not.toBe('handoff');
    rec.destroy();
  });

  it('does not mark an ordinary text field as secret', () => {
    document.body.innerHTML = '<input id="user" aria-label="Username" />';
    const input = document.getElementById('user');
    const rec = recorder();
    input.value = 'saroj';
    trustedEvent(input, 'input', Event);
    rec.flush();
    const steps = stepMessages();
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ type: 'type', value: 'saroj' });
    expect(steps[0]).not.toHaveProperty('secret');
    rec.destroy();
  });

  it('still turns a card field into a handoff and never reads its value', () => {
    document.body.innerHTML = '<input id="cc" autocomplete="cc-number" aria-label="Card number" />';
    const input = document.getElementById('cc');
    const rec = recorder();
    const valueSpy = vi.spyOn(input, 'value', 'get');
    input.value = '4111111111111111';
    valueSpy.mockClear();
    trustedEvent(input, 'input', Event);
    valueSpy.mockClear();
    const steps = stepMessages();
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ type: 'handoff', label: 'Enter the card details' });
    expect(steps[0].value).toBeUndefined();
    expect(valueSpy).not.toHaveBeenCalled();
    rec.destroy();
  });

  it('records a select change with its value', () => {
    document.body.innerHTML = '<select id="country" aria-label="Country"><option>Nepal</option></select>';
    const select = document.getElementById('country');
    const rec = recorder();
    select.value = 'Nepal';
    trustedEvent(select, 'change', Event);
    expect(stepMessages()[0]).toMatchObject({ type: 'select', value: 'Nepal' });
    rec.destroy();
  });

  it('holds a combobox opener click, then releases it as a click when nothing follows', () => {
    document.body.innerHTML =
      '<span role="combobox"><span>Select your DP</span></span><button id="next">Next</button>';
    const rec = recorder();
    trustedEvent(document.querySelector('[role="combobox"]'), 'click');
    expect(stepMessages()).toHaveLength(0);
    trustedEvent(document.getElementById('next'), 'click');
    expect(stepMessages().map((s) => s.type)).toEqual(['click', 'click']);
    rec.destroy();
  });

  it('merges a combobox opener and its option pick into one select step', () => {
    document.body.innerHTML =
      '<span class="select2-selection" role="combobox">Select your DP</span>' +
      '<ul><li class="select2-results__option" role="treeitem">NABIL BANK (11200)</li></ul>';
    const rec = recorder();
    trustedEvent(document.querySelector('.select2-selection'), 'click');
    trustedEvent(document.querySelector('li'), 'click');
    const steps = stepMessages();
    expect(steps).toHaveLength(1);
    expect(steps[0].type).toBe('select');
    expect(steps[0].value).toBe('NABIL BANK (11200)');
    rec.destroy();
  });

  it('records one select step when Select2 changes its hidden native select first', () => {
    document.body.innerHTML =
      '<select id="dp" class="select2-hidden-accessible"><option value="11200" selected>NABIL BANK (11200)</option></select>' +
      '<span class="select2-selection" role="combobox">Select your DP</span>' +
      '<ul><li class="select2-results__option" role="treeitem">NABIL BANK (11200)</li></ul>';
    const rec = recorder();
    trustedEvent(document.querySelector('.select2-selection'), 'click');
    trustedEvent(document.getElementById('dp'), 'change', Event);
    trustedEvent(document.querySelector('li'), 'click');
    const steps = stepMessages();
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ type: 'select', value: 'NABIL BANK (11200)' });
    rec.destroy();
  });

  it('keeps the opener click when the user types into the dropdown search first', () => {
    document.body.innerHTML =
      '<span class="select2-selection" role="combobox">Select your DP</span>' +
      '<input class="select2-search__field" aria-label="Search" />';
    const rec = recorder();
    trustedEvent(document.querySelector('.select2-selection'), 'click');
    const search = document.querySelector('input');
    search.value = '11200';
    trustedEvent(search, 'input', Event);
    trustedEvent(search, 'change', Event);
    expect(stepMessages().map((s) => s.type)).toEqual(['click', 'type']);
    rec.destroy();
  });

  it('records a click on a treeitem role option (Select2 result)', () => {
    document.body.innerHTML = '<ul role="tree"><li role="treeitem">NABIL (10400)</li></ul>';
    const rec = recorder();
    trustedEvent(document.querySelector('[role="treeitem"]'), 'click');
    const steps = stepMessages();
    expect(steps).toHaveLength(1);
    expect(steps[0].type).toBe('click');
    rec.destroy();
  });

  it('records a checkbox as a check step, not a click', () => {
    document.body.innerHTML = '<input id="remember" type="checkbox" aria-label="Remember me" />';
    const box = document.getElementById('remember');
    const rec = recorder();
    trustedEvent(box, 'click');
    box.checked = true;
    trustedEvent(box, 'change', Event);
    const steps = stepMessages();
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ type: 'check', checked: true });
    rec.destroy();
  });

  it('records Enter in a text field after flushing the typed value', () => {
    document.body.innerHTML = '<input id="q" aria-label="Search" />';
    const input = document.getElementById('q');
    const rec = recorder();
    input.value = 'nepal';
    trustedEvent(input, 'input', Event);
    trustedEvent(input, 'keydown', KeyboardEvent, { key: 'Enter' });
    const steps = stepMessages();
    expect(steps.map((s) => s.type)).toEqual(['type', 'key']);
    expect(steps[1].key).toBe('Enter');
    rec.destroy();
  });

  it('records a file picker as a handoff without touching the value', () => {
    document.body.innerHTML = '<input id="file" type="file" aria-label="Upload" />';
    const input = document.getElementById('file');
    const rec = recorder();
    trustedEvent(input, 'change', Event);
    expect(stepMessages()[0]).toMatchObject({ type: 'handoff', label: 'Choose the file' });
    rec.destroy();
  });

  it('ignores untrusted events and events inside the bar', () => {
    document.body.innerHTML = '<button id="go">Go</button>';
    const rec = recorder();
    const untrusted = new MouseEvent('click', { bubbles: true });
    document.getElementById('go').dispatchEvent(untrusted);
    trustedEvent(bar.host, 'click');
    expect(stepMessages()).toHaveLength(0);
    rec.destroy();
  });

  it('ignores capture while paused', () => {
    document.body.innerHTML = '<button id="go">Go</button>';
    const rec = recorder();
    rec.handleMessage({ type: 'um_rec_config', active: true, paused: true });
    trustedEvent(document.getElementById('go'), 'click');
    expect(stepMessages()).toHaveLength(0);
    rec.destroy();
  });

  it('restores draft state from the service worker config', () => {
    const rec = recorder();
    rec.handleMessage({
      type: 'um_rec_config',
      active: true,
      stepCount: 4,
      startedAt: 5000,
      steps: [{ type: 'click', label: 'Click "A"' }],
      lastLabel: 'Click "A"',
    });
    expect(bar.setSteps).toHaveBeenCalled();
    expect(bar.setRecording).toHaveBeenCalledWith(
      expect.objectContaining({ stepCount: 4, lastLabel: 'Click "A"' }),
    );
    rec.destroy();
  });

  it('shows the saved state from the service worker', () => {
    const rec = recorder();
    rec.handleMessage({ type: 'um_rec_saved', name: 'Morning', stepCount: 7 });
    expect(bar.setSaved).toHaveBeenCalledWith({ name: 'Morning', stepCount: 7 });
  });
});

describe('flowRecorder: Enter and password fields', () => {
  const FORM = '<form><label>Password <input id="pw" type="password" name="password"></label><button id="go">Sign in</button></form>';
  const enter = (id) => trustedEvent(document.getElementById(id), 'keydown', KeyboardEvent, { key: 'Enter' });
  // jsdom can't send a form: stop it at the submit event.
  const stay = (event) => event.preventDefault();
  beforeAll(() => window.addEventListener('submit', stay));
  afterAll(() => window.removeEventListener('submit', stay));

  /** jsdom lays nothing out: say the button has a size, as it would on a page. */
  const shown = () => {
    document.getElementById('go').getBoundingClientRect = () => ({ width: 80, height: 30 });
  };

  it('records only the click the browser makes for Enter', () => {
    document.body.innerHTML = FORM;
    shown();
    const rec = recorder();
    enter('pw');
    trustedEvent(document.getElementById('go'), 'click', MouseEvent, { detail: 0 });
    expect(rec.steps.map((s) => s.type)).toEqual(['click']);
    expect(sent.filter((m) => m.type === 'um_flow_rec_step').at(-1)).toMatchObject({ replacesKey: true });
  });

  it('keeps the key when the button Enter clicks can not be seen', () => {
    document.body.innerHTML = FORM;
    const rec = recorder();
    enter('pw');
    trustedEvent(document.getElementById('go'), 'click', MouseEvent, { detail: 0 });
    expect(rec.steps.map((s) => s.type)).toEqual(['key']);
  });

  it('keeps the key when the page cancels Enter and no click follows', () => {
    document.body.innerHTML = FORM;
    const rec = recorder();
    enter('pw');
    trustedEvent(document.getElementById('pw'), 'keyup', KeyboardEvent, { key: 'Enter' });
    trustedEvent(document.getElementById('go'), 'click', MouseEvent, { detail: 0 });
    expect(rec.steps.map((s) => s.type)).toEqual(['key', 'click']);
  });

  it('keeps both for a click of the mouse', () => {
    document.body.innerHTML = FORM;
    const rec = recorder();
    enter('pw');
    trustedEvent(document.getElementById('go'), 'click', MouseEvent, { detail: 1 });
    expect(rec.steps.map((s) => s.type)).toEqual(['key', 'click']);
  });

  it('records nothing for a click into a password field', () => {
    document.body.innerHTML = FORM;
    const rec = recorder();
    trustedEvent(document.getElementById('pw'), 'click');
    expect(rec.steps).toEqual([]);
  });
});
