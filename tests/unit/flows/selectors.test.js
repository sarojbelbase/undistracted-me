import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildTarget,
  probeTarget,
  resolveTarget,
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
