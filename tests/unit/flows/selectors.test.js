import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  buildTarget,
  probeTarget,
  resolveTarget,
  probeScopedTarget,
  enumerateAnchor,
  isGeneratedId,
  elementName,
  stepLabel,
} from '../../../app/flows/selectors.js';

function stubRect(el, width = 100, height = 20) {
  el.getBoundingClientRect = () => ({
    width,
    height,
    left: 10,
    top: 10,
    right: 10 + width,
    bottom: 10 + height,
    x: 10,
    y: 10,
  });
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('isGeneratedId', () => {
  it.each([':r1:', 'radix-:r2:', 'headlessui-menu-button-3', 'ember1234', 'el-12345', 'a1b2c3d4e5f6'])(
    'rejects %s',
    (id) => expect(isGeneratedId(id)).toBe(true),
  );

  it.each(['email', 'sign-in', 'user_name', 'main'])('keeps %s', (id) =>
    expect(isGeneratedId(id)).toBe(false),
  );
});

describe('buildTarget', () => {
  it('prefers a stable id over text and css', () => {
    document.body.innerHTML = '<form><label for="email">Email</label><input id="email" name="email" /></form>';
    const input = document.getElementById('email');
    const target = buildTarget(input);
    expect(target.sel[0]).toEqual({ k: 'id', v: '#email' });
    expect(target.tag).toBe('input');
  });

  it('skips generated ids and falls back to name', () => {
    document.body.innerHTML = '<input id="radix-:r1:" name="email" />';
    const target = buildTarget(document.querySelector('input'));
    expect(target.sel.some((c) => c.k === 'id')).toBe(false);
    expect(target.sel[0]).toEqual({ k: 'name', v: 'input[name="email"]' });
  });

  it('skips non-unique candidates and keeps the text index', () => {
    document.body.innerHTML = '<button>Save</button><button>Save</button><button>Cancel</button>';
    const buttons = document.querySelectorAll('button');
    const target = buildTarget(buttons[1]);
    const text = target.sel.find((c) => c.k === 'text');
    expect(text).toEqual({ k: 'text', v: 'Save', i: 1 });
    expect(target.sel.some((c) => c.k === 'aria')).toBe(false);
    expect(resolveTarget(target, document, { checkVisible: false })).toBe(buttons[1]);
  });

  it('builds a css path capped at five levels', () => {
    document.body.innerHTML = '<div><section><div><article><button>Go</button></article></div></section></div>';
    const target = buildTarget(document.querySelector('button'));
    const css = target.sel.find((c) => c.k === 'css');
    expect(css).toBeTruthy();
    expect(css.v.split(' > ').length).toBeLessThanOrEqual(5);
    expect(document.querySelectorAll(css.v)).toHaveLength(1);
  });

  it('uses aria-label as the human name and selector', () => {
    document.body.innerHTML = '<input aria-label="Search notes" />';
    const target = buildTarget(document.querySelector('input'));
    expect(target.name).toBe('Search notes');
    expect(target.sel[0]).toEqual({ k: 'aria', v: 'input[aria-label="Search notes"]' });
  });

  it('falls back to a role selector for a bare ARIA control', () => {
    document.body.innerHTML = '<input role="textbox" />';
    const target = buildTarget(document.querySelector('input'));
    expect(target.sel[0]).toEqual({ k: 'role', v: 'input[role="textbox"]' });
  });

  it('does not use a decorative role as a selector', () => {
    document.body.innerHTML = '<span role="presentation">x</span>';
    const target = buildTarget(document.querySelector('span'));
    expect(target.sel.some((c) => c.k === 'role')).toBe(false);
  });

  it('handles an element inside an open shadow root', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<button id="shadow-btn">Inside</button>';
    const target = buildTarget(shadow.querySelector('button'));
    expect(target.sel[0]).toEqual({ k: 'id', v: '#shadow-btn' });
  });

  it('returns null for a detached non-element', () => {
    expect(buildTarget(null)).toBeNull();
    expect(buildTarget({ nodeType: 3 })).toBeNull();
  });
});

describe('probeTarget', () => {
  it('reports not_found when nothing matches', () => {
    expect(probeTarget({ sel: [{ k: 'id', v: '#missing' }] })).toEqual({
      el: null,
      reason: 'not_found',
    });
  });

  it('skips hidden candidates when visibility is required', () => {
    document.body.innerHTML = '<button id="go">Go</button>';
    const el = document.getElementById('go');
    stubRect(el, 0, 0);
    expect(probeTarget({ sel: [{ k: 'id', v: '#go' }] })?.el).toBeNull();
    expect(resolveTarget({ sel: [{ k: 'id', v: '#go' }] }, document, { checkVisible: false })).toBe(el);
  });

  it('reports a disabled control', () => {
    document.body.innerHTML = '<button id="go" disabled>Go</button>';
    const el = document.getElementById('go');
    stubRect(el);
    expect(probeTarget({ sel: [{ k: 'id', v: '#go' }] })).toEqual({ el: null, reason: 'disabled' });
  });

  it('falls through a bad selector to the next candidate', () => {
    document.body.innerHTML = '<button id="go">Go</button>';
    const el = document.getElementById('go');
    stubRect(el);
    const result = probeTarget({
      sel: [{ k: 'css', v: '>>>bad' }, { k: 'id', v: '#go' }],
    });
    expect(result.el).toBe(el);
  });
});

describe('scoped resolution and loops', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  function rows() {
    document.body.innerHTML =
      '<ul id="list">' +
      '<li><button class="apply">Apply now</button></li>' +
      '<li><button class="apply">Apply now</button></li>' +
      '<li><button class="apply">Apply now</button></li>' +
      '</ul>';
    for (const b of document.querySelectorAll('button')) stubRect(b);
  }

  const textTarget = { sel: [{ k: 'text', v: 'Apply now', i: 0 }], tag: 'button', name: 'Apply now' };
  const idOnlyTarget = { sel: [{ k: 'id', v: '#only' }], tag: 'button' };

  it('resolves a text candidate within the scoped row', () => {
    rows();
    const el = probeScopedTarget(textTarget, [{ selector: '#list > li', index: 1 }], document).el;
    expect(el).toBe(document.querySelectorAll('button')[1]);
  });

  it('drops document-anchored id candidates inside a scope', () => {
    rows();
    const li = document.querySelectorAll('li')[0];
    const btn = li.querySelector('button');
    btn.id = 'only';
    stubRect(btn);
    const scoped = probeScopedTarget(idOnlyTarget, [{ selector: '#list > li', index: 0 }], document);
    expect(scoped.el).toBeNull();
    expect(scoped.reason).toBe('not_found');
  });

  it('reports not_found when the scope index is out of range', () => {
    rows();
    const scoped = probeScopedTarget(textTarget, [{ selector: '#list > li', index: 5 }], document);
    expect(scoped.el).toBeNull();
    expect(scoped.reason).toBe('not_found');
  });

  it('enumerates anchors and derives the repeating container', () => {
    rows();
    const info = enumerateAnchor(textTarget, [], document);
    expect(info.count).toBe(3);
    expect(info.container).toBe('#list > li');
  });

  it('returns count 1 and no container for a single match', () => {
    rows();
    const btn = document.querySelectorAll('button')[0];
    btn.id = 'only';
    stubRect(btn);
    const info = enumerateAnchor({ sel: [{ k: 'id', v: '#only' }], tag: 'button' }, [], document);
    expect(info.count).toBe(1);
    expect(info.container).toBeNull();
  });

  it('returns count 0 when the anchor is absent', () => {
    document.body.innerHTML = '<div></div>';
    const info = enumerateAnchor(textTarget, [], document);
    expect(info.count).toBe(0);
    expect(info.container).toBeNull();
  });
});

describe('labels', () => {
  it('builds human labels per step type', () => {
    const target = { name: 'Sign in' };
    expect(stepLabel('click', target)).toBe('Click "Sign in"');
    expect(stepLabel('type', { name: 'Email' })).toBe('Type in "Email"');
    expect(stepLabel('select', target, { value: 'Nepal' })).toBe('Choose "Nepal"');
    expect(stepLabel('check', { name: 'Remember me' }, { checked: true })).toBe('Tick "Remember me"');
    expect(stepLabel('key', target, { key: 'Enter' })).toBe('Press Enter');
    expect(stepLabel('wait', target, { ms: 2000 })).toBe('Wait 2 seconds');
    expect(stepLabel('goto', target, { url: 'https://example.com/a' })).toBe('Open example.com/a');
  });

  it('reads a fallback name from placeholder', () => {
    document.body.innerHTML = '<input placeholder="Your email" />';
    expect(elementName(document.querySelector('input'))).toBe('Your email');
  });
});

describe('shadow roots', () => {
  const target = { sel: [{ k: 'id', v: '#go' }, { k: 'css', v: '.missing' }, { k: 'text', v: 'Go' }] };

  it('are found once per lookup, not once per selector', () => {
    document.body.innerHTML = '<p>Nothing here</p>';
    const walks = vi.spyOn(document, 'querySelectorAll');
    probeTarget(target);
    expect(walks.mock.calls.filter(([selector]) => selector === '*')).toHaveLength(1);
    walks.mockRestore();
  });

  it('are looked for again by the next lookup', () => {
    const host = document.createElement('div');
    document.body.append(host);
    expect(probeTarget(target).el).toBeNull();

    host.attachShadow({ mode: 'open' }).innerHTML = '<button id="go">Go</button>';
    stubRect(host.shadowRoot.getElementById('go'));
    expect(probeTarget(target).el?.id).toBe('go');
  });
});

describe('positional candidates and the run bar', () => {
  const box = () => ({ width: 100, height: 20, left: 10, top: 10, right: 110, bottom: 30, x: 10, y: 10 });
  const original = Element.prototype.getBoundingClientRect;
  beforeEach(() => {
    Element.prototype.getBoundingClientRect = box;
  });
  afterEach(() => {
    Element.prototype.getBoundingClientRect = original;
    delete document.elementFromPoint;
    delete document.elementsFromPoint;
  });

  const page = (html) => {
    document.body.innerHTML = html;
  };
  const only = (target, kind) => ({ ...target, sel: target.sel.filter((c) => c.k === kind) });
  const recorded = (selector) => buildTarget(document.querySelector(selector));

  it('refuse an element with another name in the same place', () => {
    page('<form><label><input name="note" placeholder="Note"></label><button>Save note</button></form>');
    const note = recorded('input');
    const save = recorded('button');
    expect(probeTarget(note).el).toBe(document.querySelector('input'));

    page('<form><label><input name="user" placeholder="User"></label><button>Sign in</button></form>');
    expect(probeTarget(note)).toEqual({ el: null, reason: 'not_found' });
    expect(probeTarget(save)).toEqual({ el: null, reason: 'not_found' });
  });

  it('refuse another tag', () => {
    page('<div><button>Go</button></div>');
    const target = { sel: [{ k: 'css', v: 'div:nth-of-type(1) > :first-child' }], tag: 'button' };
    page('<div><a>Go</a></div>');
    expect(probeTarget(target).el).toBeNull();
  });

  it.each([
    ['an input', '<div><input placeholder="City"></div>', 'input', (el) => { el.value = 'Pokhara'; }],
    ['a select', '<div><select><option>One</option></select></div>', 'select', (el) => { el.add(new Option('Two')); }],
    ['a text area', '<div><textarea>draft of Monday</textarea></div>', 'textarea', (el) => { el.textContent = ''; }],
    ['an editable box', '<div><div contenteditable="true">hello</div></div>', '[contenteditable]', (el) => { el.textContent = ''; }],
    ['a button from an input', '<div><input type="submit" value="Sign in"></div>', 'input', () => {}],
  ])('still find %s after what it holds has changed', (_name, html, selector, change) => {
    page(html);
    const target = only(recorded(selector), 'css');
    change(document.querySelector(selector));
    expect(probeTarget(target).el).toBe(document.querySelector(selector));
  });

  it('do not take what was written in a box for its name or a way to find it', () => {
    page('<div><div contenteditable="true">my private words</div></div>');
    const target = recorded('[contenteditable]');
    expect(target.name).toBeUndefined();
    expect(target.text).toBeUndefined();
    expect(target.sel.map((c) => c.k)).toEqual(['css']);
  });

  it('still find an older editable box that was named after its text', () => {
    page('<div><div contenteditable="true"></div></div>');
    const target = { sel: [{ k: 'css', v: 'div:nth-of-type(1) > div:nth-of-type(1)' }], tag: 'div', name: 'typed then' };
    expect(probeTarget(target).el).toBe(document.querySelector('[contenteditable]'));
  });

  it('tell two input buttons apart by their value', () => {
    page('<div><input type="submit" value="Save"></div>');
    const target = only(recorded('input'), 'css');
    page('<div><input type="submit" value="Delete account"></div>');
    expect(probeTarget(target).el).toBeNull();
  });

  it('never count the run bar as covering a target', () => {
    page('<button id="go">Go</button><div id="um-flow-bar-host"></div><div id="overlay"></div>');
    const target = { sel: [{ k: 'id', v: '#go' }], tag: 'button' };
    const byId = (id) => document.getElementById(id);
    document.elementFromPoint = () => byId('um-flow-bar-host');
    expect(probeTarget(target).el).toBe(byId('go'));

    // Something of the page's own under the bar still does.
    document.elementsFromPoint = () => [byId('um-flow-bar-host'), byId('overlay'), byId('go')];
    expect(probeTarget(target).reason).toBe('covered');
  });
});
