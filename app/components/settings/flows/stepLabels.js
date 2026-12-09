/**
 * Labels, glyphs and formatting for the Flows UI.
 *
 * Kept in one module so the list, the editor, the run action and the run
 * reasons all read the same strings. No component state lives here.
 *
 * @since 5.4.0
 */
import {
  ArrowUpRightCircleFill,
  CheckCircleFill,
  ClockFill,
  CursorFill,
  ListUl,
  LockFill,
  TerminalFill,
} from '../../../icons';

/** Glyph per step type, shared by the editor rows. */
export const STEP_ICONS = {
  goto: ArrowUpRightCircleFill,
  click: CursorFill,
  type: TerminalFill,
  select: ListUl,
  check: CheckCircleFill,
  key: TerminalFill,
  wait: ClockFill,
  handoff: LockFill,
};

/** Short noun per step type, used in sub-lines and announcements. */
export const STEP_TYPE_LABELS = {
  goto: 'Open',
  click: 'Click',
  type: 'Type',
  select: 'Choose',
  check: 'Tick',
  key: 'Press',
  wait: 'Wait',
  handoff: 'You',
};

/** Human failure reasons, matching DESIGN.md section 2.4. */
export const RUN_REASON_LABELS = {
  not_found: "Couldn't find this element",
  covered: 'Something is covering it',
  disabled: 'It is turned off',
  origin: 'The page moved to another site',
  blocked: 'The site ignored the click',
  bad_selector: "Can't read this step",
  timeout: 'The page took too long',
  stopped: 'It was stopped',
  missing: 'This flow is not on this device',
  busy: 'Another flow is running',
  unattended: 'Run on its own is off',
  vault: 'This flow cannot be opened on this device',
  no_tab: 'The tab could not open',
};

/** One-line status for a flow row, by priority. */
export function flowStatus({ flow, run, activeRun, ageLabel }) {
  if (activeRun?.flowId === flow.id) {
    const total = flow.stepCount || activeRun.total || 0;
    const i = Math.min((activeRun.i ?? 0) + 1, total || (activeRun.i ?? 0) + 1);
    if (activeRun.waiting) return { text: `Needs you at step ${i}`, tone: 'warn' };
    return { text: `Running ${i} of ${total || '?'}`, tone: 'accent' };
  }
  if (run && run.ok === false && Number.isInteger(run.failedAt)) {
    const reason = RUN_REASON_LABELS[run.reason] ?? 'It stopped';
    return { text: `Failed at step ${run.failedAt + 1} (${reason})`, tone: 'danger' };
  }
  if (run?.at) return { text: `Ran ${ageLabel || 'recently'}`, tone: 'muted' };
  return { text: 'Never ran', tone: 'muted' };
}

/** Host shown on a step row. */
export function originHost(origin) {
  if (!origin) return '';
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

/** Human label for one step, falling back to its type. */
export function stepLabel(step) {
  if (!step) return '';
  if (step.label) return step.label;
  if (step.type === 'goto') {
    try {
      return `Open ${new URL(step.url).host}`;
    } catch {
      return 'Open page';
    }
  }
  if (step.type === 'wait') return `Wait ${Math.round((step.ms ?? 0) / 1000)}s`;
  return STEP_TYPE_LABELS[step.type] ?? step.type;
}

/** Element sub-line: tag, accessible name, host. */
export function stepDetail(step) {
  if (!step) return '';
  if (step.type === 'handoff') return 'You type this when it runs';
  if (step.type === 'wait') return 'Pause before the next step';
  if (step.type === 'goto') return originHost(step.origin) || '';
  const parts = [];
  if (step.target?.tag) parts.push(step.target.tag);
  if (step.target?.name) parts.push(step.target.name);
  const host = originHost(step.origin);
  if (host) parts.push(host);
  return parts.join(' · ');
}
