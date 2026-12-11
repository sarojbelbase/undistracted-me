import { describe, it, expect, vi } from 'vitest';
import { startEngagement } from '../../../app/utilities/telemetry/engagement';

function setup() {
  let t = 0;
  const send = vi.fn();
  document.body.innerHTML = '<div data-widget-type="pomodoro"><button id="p">go</button></div><div data-widget-type="notes"><span id="n">x</span></div><p id="out">x</p>';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis });
  let vis = 'visible';
  const stop = startEngagement({ now: () => t, send });
  return {
    send, stop,
    advance: (ms) => { t += ms; },
    hide: () => { vis = 'hidden'; document.dispatchEvent(new Event('visibilitychange')); },
    show: () => { vis = 'visible'; document.dispatchEvent(new Event('visibilitychange')); },
  };
}

describe('startEngagement', () => {
  it('reports the first interaction per widget type only', () => {
    const { send, stop } = setup();
    const click = (id) => document.getElementById(id).dispatchEvent(new Event('pointerdown', { bubbles: true }));
    click('p'); click('p'); click('n'); click('out');
    expect(send.mock.calls.map((c) => c[1].widget_type)).toEqual(['pomodoro', 'notes']);
    stop();
  });

  it('counts only visible time and sends app_closed once via sendBeacon', () => {
    const { send, stop, advance, hide, show } = setup();
    advance(10_000); hide(); advance(60_000); show(); advance(5_000);
    document.getElementById('p').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('pagehide'));
    const closed = send.mock.calls.filter((c) => c[0] === 'app_closed');
    expect(closed).toHaveLength(1);
    expect(closed[0][1]).toEqual({ visible_seconds: 15, widgets_used: 1, widget_types_used: ['pomodoro'] });
    expect(closed[0][2]).toEqual({ transport: 'sendBeacon' });
    stop();
  });
});
