/**
 * Shared in-page bar for the flow recorder and player.
 *
 * Lives in a closed shadow root so page CSS cannot restyle or read it. All
 * text is set with `textContent`; step labels are never parsed as HTML.
 * Fixed colors keep the bar legible over any page, independent of the app
 * theme. Motion (the recording dot) is disabled under reduced motion.
 *
 * @since 5.4.0
 */

const HOST_ID = 'um-flow-bar-host';

const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
  .bar {
    position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%) translateY(0);
    z-index: 2147483647; width: min(560px, calc(100vw - 24px));
    background: rgba(31, 29, 26, .96); color: #f4efe6;
    border-radius: 12px; box-shadow: 0 4px 14px rgba(0, 0, 0, .22);
    padding: 6px 8px; display: flex; align-items: center; gap: 8px;
    font-size: 12px; font-weight: 500; line-height: 1.4;
    animation: enter 160ms ease-out;
  }
  @keyframes enter { from { opacity: 0; transform: translateX(-50%) translateY(8px); } }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #e5484d; flex: none; }
  .dot[data-paused="true"] { background: transparent; box-shadow: inset 0 0 0 2px #a39b8e; }
  .dot[data-tone="run"] { background: #d9a45a; }
  .dot[data-pulse="true"] { animation: pulse 1.4s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .45; } }
  .text { display: flex; align-items: baseline; gap: 6px; min-width: 0; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .muted { color: #a39b8e; }
  .timer { font-variant-numeric: tabular-nums; color: #a39b8e; }
  .label { overflow: hidden; text-overflow: ellipsis; }
  .actions { display: flex; gap: 6px; flex: none; }
  button {
    all: unset; cursor: pointer; color: #f4efe6; background: rgba(255,255,255,.08);
    height: 28px; padding: 0 10px; border-radius: 8px; font-size: 12px; font-weight: 600;
    display: inline-flex; align-items: center; justify-content: center;
  }
  button:hover { background: rgba(255,255,255,.16); }
  button:focus-visible { outline: 2px solid #f4efe6; outline-offset: 1px; }
  button[data-primary="true"] { background: #f4efe6; color: #1f1d1a; }
  button[data-primary="true"]:hover { background: #fff; }
  button[data-danger="true"] { color: #f4b3b5; }
  button[hidden] { display: none; }
  .expand { width: 28px; padding: 0; }
  .list {
    position: fixed; left: 50%; transform: translateX(-50%); bottom: 54px;
    z-index: 2147483647; width: min(560px, calc(100vw - 24px));
    max-height: 168px; overflow-y: auto; display: none;
    background: rgba(31, 29, 26, .96); color: #f4efe6;
    border-radius: 10px; box-shadow: 0 4px 14px rgba(0, 0, 0, .22);
    padding: 6px; font-size: 12px;
  }
  .list[data-open="true"] { display: block; }
  .row { display: flex; align-items: center; gap: 6px; padding: 4px 6px; color: #f4efe6; }
  .row + .row { border-top: 1px solid rgba(255,255,255,.10); }
  .glyph { color: #a39b8e; flex: none; width: 14px; text-align: center; }
  .row-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chip { color: #a39b8e; background: rgba(255,255,255,.08); border-radius: 5px; padding: 0 5px; font-size: 10px; flex: none; }
  .toast {
    position: fixed; left: 50%; transform: translateX(-50%); bottom: 60px;
    z-index: 2147483647; max-width: min(520px, calc(100vw - 24px));
    background: #1f1d1a; color: #f4efe6; border-radius: 8px;
    padding: 7px 10px; font-size: 12px; box-shadow: 0 4px 14px rgba(0, 0, 0, .22);
  }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 480px) {
    .bar .wide { display: none; }
    .list[data-narrow-open="true"] .wide { display: inline-flex; }
  }
  @media (prefers-reduced-motion: reduce) {
    .bar { animation: none; }
    .dot[data-pulse="true"] { animation: none; }
  }
`;

/** Human glyph per step type. Text only, never an emoji. */
const GLYPH = {
  goto: '→',
  click: '▸',
  type: 'T',
  select: '▾',
  check: '✓',
  key: '↵',
  wait: '…',
  handoff: '⌂',
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, options = {}) {
  const node = el('button', options.className, label);
  node.type = 'button';
  if (options.primary) node.dataset.primary = 'true';
  if (options.danger) node.dataset.danger = 'true';
  if (options.title) node.title = options.title;
  if (options.onClick) node.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    options.onClick();
  });
  return node;
}

/**
 * Mount the bar. Returns a controller with render helpers.
 *
 * @param {object} options
 * @param {'record'|'run'} options.mode
 * @param {Function} [options.onPause]
 * @param {Function} [options.onResume]
 * @param {Function} [options.onStop]
 * @param {Function} [options.onDiscard]
 * @param {Function} [options.onContinue]
 * @param {Function} [options.onReview]
 * @param {Function} [options.onDone]
 * @returns {object}
 */
export function mountBar(options = {}) {
  const existing = document.getElementById(HOST_ID);
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = CSS;
  shadow.appendChild(style);

  const bar = el('div', 'bar');
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', options.mode === 'run' ? 'Flow run' : 'Flow recording');

  const dot = el('span', 'dot');
  dot.dataset.pulse = 'true';
  if (options.mode === 'run') dot.dataset.tone = 'run';

  const text = el('span', 'text');
  const main = el('span', 'label');
  const timer = el('span', 'timer');
  const meta = el('span', 'muted');
  const label = el('span', 'label');
  text.append(main, timer, meta, label);

  const actions = el('div', 'actions');
  const pauseBtn = button('Pause', { className: 'wide' });
  const stopBtn = button(options.mode === 'run' ? 'Stop' : 'Stop and save', { primary: true, onClick: () => options.onStop?.() });
  const discardBtn = button('Discard', { danger: true, className: 'wide', onClick: () => options.onDiscard?.() });
  const continueBtn = button('Continue', { primary: true, onClick: () => options.onContinue?.() });
  const closeBtn = button('Close', { onClick: () => options.onDone?.() });
  const reviewBtn = button('Review', { onClick: () => options.onReview?.() });
  const doneBtn = button('Done', { primary: true, onClick: () => options.onDone?.() });
  const expandBtn = button('▴', { className: 'expand', title: 'Show recorded steps', onClick: () => toggleList() });
  continueBtn.hidden = true;
  closeBtn.hidden = true;
  reviewBtn.hidden = true;
  doneBtn.hidden = true;
  actions.append(pauseBtn, stopBtn, discardBtn, continueBtn, closeBtn, reviewBtn, doneBtn, expandBtn);

  bar.append(dot, text, actions);

  const list = el('div', 'list');
  list.setAttribute('aria-label', 'Recorded steps');
  const live = el('div', 'sr');
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('aria-atomic', 'true');

  shadow.append(bar, list, live);
  (document.body || document.documentElement).appendChild(host);

  let listOpen = false;
  let mode = options.mode === 'run' ? 'run' : 'record';

  function setListOpen(open) {
    listOpen = open;
    list.dataset.open = open ? 'true' : 'false';
    list.dataset.narrowOpen = open ? 'true' : 'false';
    expandBtn.textContent = open ? '▾' : '▴';
    expandBtn.title = open ? 'Hide recorded steps' : 'Show recorded steps';
    expandBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      const rows = list.querySelectorAll('.row');
      if (rows.length > 0) rows[rows.length - 1].scrollIntoView({ block: 'nearest' });
    }
  }

  function toggleList() {
    setListOpen(!listOpen);
  }

  function announce(message) {
    live.textContent = message;
  }

  const controller = {
    host,
    shadow,

    /** True when an event path runs through the bar. */
    ownsPath(path) {
      return Array.isArray(path) && (path.includes(host) || path.some((node) => node === shadow));
    },

    setRecording({ paused = false, elapsedMs = 0, stepCount = 0, lastLabel = '' } = {}) {
      mode = 'record';
      dot.dataset.paused = paused ? 'true' : 'false';
      dot.dataset.pulse = paused ? 'false' : 'true';
      main.textContent = paused ? 'Paused' : 'Recording';
      const total = Math.floor(elapsedMs / 1000);
      timer.textContent = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
      meta.textContent = `${stepCount} step${stepCount === 1 ? '' : 's'}${stepCount > 0 ? ' ·' : ''}`;
      label.textContent = lastLabel;
      pauseBtn.textContent = paused ? 'Resume' : 'Pause';
      pauseBtn.onclick = null;
      pauseBtn.removeEventListener('click', pauseBtn._handler);
      // Rebind through the options so pause/resume share one handler.
      pauseBtn._handler = (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (paused) options.onResume?.();
        else options.onPause?.();
      };
      pauseBtn.addEventListener('click', pauseBtn._handler);
      stopBtn.hidden = false;
      discardBtn.hidden = false;
      continueBtn.hidden = true;
      closeBtn.hidden = true;
      reviewBtn.hidden = true;
      doneBtn.hidden = true;
      expandBtn.hidden = false;
    },

    setSaving() {
      stopBtn.disabled = true;
      discardBtn.disabled = true;
      pauseBtn.disabled = true;
      stopBtn.textContent = 'Saving…';
    },

    setSaved({ name = '', stepCount = 0 } = {}) {
      dot.dataset.pulse = 'false';
      dot.dataset.paused = 'false';
      main.textContent = `Saved "${name}" (${stepCount} step${stepCount === 1 ? '' : 's'})`;
      timer.textContent = '';
      meta.textContent = '';
      label.textContent = '';
      pauseBtn.hidden = true;
      stopBtn.hidden = true;
      discardBtn.hidden = true;
      expandBtn.hidden = true;
      reviewBtn.hidden = false;
      doneBtn.hidden = false;
      setListOpen(false);
      controller._savedTimer = setTimeout(() => controller.destroy(), 6000);
    },

    setRunning({ name = '', index = 0, total = 0 } = {}) {
      mode = 'run';
      dot.dataset.pulse = 'false';
      dot.dataset.tone = 'run';
      main.textContent = `Running ${name}`;
      timer.textContent = '';
      meta.textContent = `${index} of ${total}`;
      label.textContent = '';
      pauseBtn.hidden = true;
      discardBtn.hidden = true;
      expandBtn.hidden = true;
      stopBtn.hidden = false;
      stopBtn.textContent = 'Stop';
      stopBtn.disabled = false;
      continueBtn.hidden = true;
      closeBtn.hidden = true;
      reviewBtn.hidden = true;
      doneBtn.hidden = true;
    },

    setHandoff({ label: handoffText = 'Your turn' } = {}) {
      mode = 'run';
      dot.dataset.pulse = 'false';
      dot.dataset.tone = 'run';
      main.textContent = 'Your turn:';
      label.textContent = handoffText;
      meta.textContent = '';
      stopBtn.hidden = true;
      continueBtn.hidden = false;
      announce(`Your turn: ${handoffText}`);
    },

    setFailure({ text = 'Stopped' } = {}) {
      mode = 'run';
      dot.dataset.pulse = 'false';
      dot.dataset.tone = 'run';
      main.textContent = text;
      label.textContent = '';
      meta.textContent = '';
      continueBtn.hidden = true;
      stopBtn.hidden = true;
      discardBtn.hidden = true;
      expandBtn.hidden = true;
      closeBtn.hidden = false;
    },

    setSteps(steps = []) {
      list.textContent = '';
      for (const step of steps) {
        const row = el('div', 'row');
        const glyph = el('span', 'glyph', GLYPH[step.type] ?? '•');
        const rowLabel = el('span', 'row-label', step.label || 'Step');
        const chip = el('span', 'chip', step.target?.tag || step.type);
        row.append(glyph, rowLabel, chip);
        list.appendChild(row);
      }
      if (listOpen) {
        const rows = list.querySelectorAll('.row');
        if (rows.length > 0) rows[rows.length - 1].scrollIntoView({ block: 'nearest' });
      }
    },

    toast(message, ms = 3000) {
      const node = el('div', 'toast', message);
      shadow.appendChild(node);
      setTimeout(() => node.remove(), ms);
    },

    announce,

    destroy() {
      clearTimeout(controller._savedTimer);
      host.remove();
    },
  };

  setListOpen(false);
  return controller;
}

/** The bar host id, exported so tests and the recorder can find it. */
export const BAR_HOST_ID = HOST_ID;
