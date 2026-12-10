/**
 * Labels, glyphs and formatting for the Flows UI.
 *
 * Kept in one module so the list, the editor, the run action and the run
 * reasons all read the same strings. No component state lives here.
 *
 * @since 5.4.0
 */
import {
  ArrowRepeat,
  ArrowUpRightCircleFill,
  CheckCircleFill,
  ClockFill,
  CursorFill,
  ListUl,
  LockFill,
  QuestionCircleFill,
  TerminalFill,
} from '../../../icons';
import { unattendedBlockers } from '../../../flows/schema';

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
  if: QuestionCircleFill,
  each: ArrowRepeat,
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
  if: 'If',
  each: 'For each',
};

/** Human failure reasons, matching DESIGN.md section 2.4. */
export const RUN_REASON_LABELS = {
  not_found: "Couldn't find this element",
  covered: 'Something is covering it',
  disabled: 'It is turned off',
  origin: 'The page moved to another site',
  input_site: 'A saved detail is locked to a different site',
  input_missing: 'A saved detail was removed from this flow',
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

/**
 * What to do next so a flow can run on its own, or '' when nothing is in the
 * way. Mirrors the gate in `canRunFlowUnattended`.
 */
export function unattendedFix(flow) {
  const blockers = unattendedBlockers(flow);
  if (blockers.includes('missing_details')) return 'Add the missing details.';
  if (blockers.includes('needs_you')) return 'It asks you for something while it runs, so it needs you there.';
  if (blockers.includes('untested')) return 'Test it, then turn on Run on its own.';
  if (!flow?.flags?.allowUnattended) return 'Turn on Run on its own in the flow.';
  return '';
}

/** One-line status for a flow row, by priority. */
export function flowStatus({ flow, run, activeRun, ageLabel }) {
  if (activeRun?.flowId === flow.id) {
    // The runner counts steps from 1 (`i` is the step now running).
    const total = flow.stepCount || activeRun.total || 0;
    const at = Math.max(1, activeRun.i ?? 1);
    const i = total ? Math.min(at, total) : at;
    if (activeRun.waiting) return { text: `Needs you at step ${i}`, tone: 'warn' };
    return { text: `Running ${i} of ${total || '?'}`, tone: 'accent' };
  }
  if (flow.inputsReady === false) return { text: 'Add your details', tone: 'warn' };
  if (run && run.ok === false && Number.isInteger(run.failedAt)) {
    const reason = RUN_REASON_LABELS[run.reason] ?? 'It stopped';
    // `failedAt` counts from 1, like the runner's notification.
    return { text: `Failed at step ${Math.max(1, run.failedAt)} (${reason})`, tone: 'danger' };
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

/** Accessible name for a target, falling back through the text selector. */
function targetName(target) {
  if (!target) return 'the element';
  if (target.name) return target.name;
  const text = target.sel?.find((s) => s.k === 'text')?.v;
  if (text) return text;
  return 'the element';
}

/** "If" summary with the target name: `"Apply now" is present`. */
function conditionLabel(condition) {
  const quoted = `"${targetName(condition?.target)}"`;
  switch (condition?.kind) {
    case 'exists':
      return `${quoted} is present`;
    case 'absent':
      return `${quoted} is absent`;
    case 'text':
      return `${quoted} text ${condition.op} "${condition.value}"`;
    case 'value':
      return `${quoted} value ${condition.op} "${condition.value}"`;
    case 'checked':
      return `${quoted} is ${condition.checked ? 'checked' : 'not checked'}`;
    default:
      return quoted;
  }
}

/** Short condition sub-line, without the target name. */
function conditionDetail(condition) {
  switch (condition?.kind) {
    case 'exists':
      return 'present';
    case 'absent':
      return 'absent';
    case 'text':
      return `text ${condition.op} "${condition.value}"`;
    case 'value':
      return `value ${condition.op} "${condition.value}"`;
    case 'checked':
      return condition.checked ? 'checked' : 'not checked';
    default:
      return '';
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
  if (step.type === 'if') return `If: ${conditionLabel(step.condition)}`;
  if (step.type === 'each') return `For each: "${targetName(step.target)}"`;
  return STEP_TYPE_LABELS[step.type] ?? step.type;
}

/** Element sub-line: tag, accessible name, host. */
export function stepDetail(step) {
  if (!step) return '';
  if (step.type === 'handoff') return 'You type this when it runs';
  if (step.type === 'wait') return 'Pause before the next step';
  if (step.type === 'goto') return originHost(step.origin) || '';
  if (step.type === 'if') return conditionDetail(step.condition);
  if (step.type === 'each') {
    const parts = [];
    if (step.target?.tag) parts.push(step.target.tag);
    if (step.target?.name) parts.push(step.target.name);
    const host = originHost(step.origin);
    if (host) parts.push(host);
    return parts.join(' · ');
  }
  const parts = [];
  if (step.target?.tag) parts.push(step.target.tag);
  if (step.target?.name) parts.push(step.target.name);
  const host = originHost(step.origin);
  if (host) parts.push(host);
  return parts.join(' · ');
}
