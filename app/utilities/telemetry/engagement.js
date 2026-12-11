/**
 * Engagement telemetry: how long a new tab is actually looked at and which
 * widgets get used (not just added).
 *
 * - `widget_interacted { widget_type }`: the first pointer or key interaction
 *   with each widget type, once per page load. Only the type is sent, never
 *   what was clicked or typed.
 * - `app_closed { visible_seconds, widgets_used, widget_types_used }`: sent once
 *   when the page is hidden for good (pagehide), over sendBeacon so it survives
 *   the tab closing. `visible_seconds` counts only time the tab was visible.
 *
 * Listeners are passive and delegated on the document: no per-widget wiring.
 */

import { track } from './index';
import { TELEMETRY_EVENTS } from './constants';

/**
 * Start tracking. Returns a stop function (removes listeners).
 * `deps` exists for tests.
 */
export function startEngagement({ doc = globalThis.document, win = globalThis, now = () => Date.now(), send = track } = {}) {
  if (!doc || !win?.addEventListener) return () => {};

  let visibleMs = 0;
  let visibleSince = doc.visibilityState === 'visible' ? now() : null;
  const used = new Set();
  let closed = false;

  const onVisibility = () => {
    if (doc.visibilityState === 'visible') {
      if (visibleSince === null) visibleSince = now();
    } else if (visibleSince !== null) {
      visibleMs += now() - visibleSince;
      visibleSince = null;
    }
  };

  const onInteract = (e) => {
    const el = e.target?.closest?.('[data-widget-type]');
    const type = el?.getAttribute?.('data-widget-type');
    if (!type || used.has(type)) return;
    used.add(type);
    send(TELEMETRY_EVENTS.WIDGET_INTERACTED, { widget_type: type });
  };

  const onPageHide = () => {
    if (closed) return;
    closed = true;
    onVisibility();
    if (visibleSince !== null) {
      visibleMs += now() - visibleSince;
      visibleSince = null;
    }
    send(
      TELEMETRY_EVENTS.APP_CLOSED,
      {
        visible_seconds: Math.round(visibleMs / 1000),
        widgets_used: used.size,
        widget_types_used: [...used],
      },
      { transport: 'sendBeacon' },
    );
  };

  doc.addEventListener('visibilitychange', onVisibility);
  doc.addEventListener('pointerdown', onInteract, { capture: true, passive: true });
  doc.addEventListener('keydown', onInteract, { capture: true, passive: true });
  win.addEventListener('pagehide', onPageHide);

  return () => {
    doc.removeEventListener('visibilitychange', onVisibility);
    doc.removeEventListener('pointerdown', onInteract, { capture: true });
    doc.removeEventListener('keydown', onInteract, { capture: true });
    win.removeEventListener('pagehide', onPageHide);
  };
}
