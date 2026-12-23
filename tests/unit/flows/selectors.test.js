import { describe, it, expect, beforeEach, vi } from 'vitest';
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
