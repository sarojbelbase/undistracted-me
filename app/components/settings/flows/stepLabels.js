/**
 * Step names, run status and icons for the Flows UI.
 *
 * Kept in one module so the list, the editor and the "Run a flow" action all say
 * the same thing. The words themselves live in copy.js.
 *
 * @since 5.4.0
 */
import {
  ArrowRepeat,
  ArrowUpRightCircleFill,
  CheckCircleFill,
  ClockFill,
  Command,
  CursorFill,
  ListUl,
  PencilFill,
  PersonFill,
  QuestionCircleFill,
} from '../../../icons';
import { unattendedBlockers } from '../../../flows/schema';
import { FLOWS_COPY } from './copy';

const COPY = FLOWS_COPY.steps;

/** Icon per step type, shared by the editor rows. */
export const STEP_ICONS = {
  goto: ArrowUpRightCircleFill,
  click: CursorFill,
  type: PencilFill,
  select: ListUl,
  check: CheckCircleFill,
  key: Command,
  wait: ClockFill,
  handoff: PersonFill,
  if: QuestionCircleFill,
  each: ArrowRepeat,
};

export const STEP_TYPE_LABELS = COPY.types;

/** Why a run stopped, in words. `''` when no reason was stored. */
export const runReason = (reason) => (reason ? (FLOWS_COPY.reasons[reason] ?? FLOWS_COPY.reasons.other) : '');

/**
 * What to do next so a flow can run on its own, or '' when nothing is in the
 * way. Mirrors the gate in `canRunFlowUnattended`.
 */
export function unattendedFix(flow) {
  const { fixes } = FLOWS_COPY.runFlow;
  const blockers = unattendedBlockers(flow);
  const first = ['missing_details', 'needs_you', 'untested'].find((b) => blockers.includes(b));
  if (first) return fixes[first];
  return flow?.flags?.allowUnattended ? '' : fixes.off;
}

/** One-line status for a flow row, by priority. `why` comes with a failed run. */
export function flowStatus({ flow, run, activeRun, ageLabel }) {
  const { status } = FLOWS_COPY;
  if (activeRun?.flowId === flow.id) {
    // The runner counts steps from 1 (`i` is the step now running).
    const total = flow.stepCount || activeRun.total || 0;
    const at = Math.max(1, activeRun.i ?? 1);
    const step = total ? Math.min(at, total) : at;
    if (activeRun.waiting) return { text: status.waiting(step), tone: 'warn' };
    return { text: status.running(step, total), tone: 'accent' };
  }
  if (flow.inputsReady === false) return { text: status.details, tone: 'warn' };
  if (run && run.ok === false && Number.isInteger(run.failedAt)) {
    // `failedAt` counts from 1, like the runner's notification.
    return {
      text: status.failed(Math.max(1, run.failedAt)),
      tone: 'danger',
      why: runReason(run.reason) || FLOWS_COPY.reasons.other,
    };
  }
  if (run?.at) return { text: status.ran(ageLabel), tone: 'muted' };
  return { text: status.never, tone: 'muted' };
}

/** Host shown on a step row, `example.com`. */
export function originHost(origin) {
  if (!origin) return '';
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

/** A page without its query, which can hold private things: `example.com/reports`. */
function pageOf(url) {
  try {
    const { host, pathname } = new URL(url);
    return host + pathname.replace(/\/$/, '');
  } catch {
    return '';
  }
}

/** What a target is called on the page: its name, else its text. */
const targetName = (target) => target?.name || target?.sel?.find((s) => s.k === 'text')?.v;

function quoted(target) {
  const name = targetName(target);
  return name ? `"${name}"` : COPY.somewhere;
}

/** A target as a choice in a list, `Button "Log in"`. '' when it has no name. */
export function targetLabel(target, type) {
  if (!targetName(target)) return '';
  const kind = COPY.kinds[type] ?? COPY.kinds[target.tag];
  return kind ? `${kind} ${quoted(target)}` : quoted(target);
}

/** `If "Apply now" is on the page`. */
function conditionLabel(condition) {
  const name = quoted(condition?.target);
  const how = FLOWS_COPY.fields.op[condition?.op];
  switch (condition?.kind) {
    case 'absent':
      return COPY.absent(name);
    case 'text':
      return COPY.text(name, how, condition.value ?? '');
    case 'value':
      return COPY.value(name, how, condition.value ?? '');
    case 'checked':
      return condition.checked ? COPY.checked(name) : COPY.unchecked(name);
    default:
      return COPY.exists(name);
  }
}

/** The name of one step: the recorded one, else what it does and to what. */
export function stepLabel(step) {
  if (!step) return '';
  if (step.label) return step.label;
  switch (step.type) {
    case 'goto': {
      const host = originHost(step.url);
      return host ? `${COPY.types.goto} ${host}` : COPY.openPage;
    }
    case 'wait':
      return COPY.wait(Math.round((step.ms ?? 0) / 1000));
    case 'if':
      return conditionLabel(step.condition);
    case 'each':
      return COPY.each(quoted(step.target));
    case 'click':
    case 'type':
    case 'select':
    case 'check':
      return `${COPY.types[step.type]} ${quoted(step.target)}`;
    default:
      return COPY.types[step.type] ?? step.type;
  }
}

/** The line under it: what it works on and where, "Button on example.com". */
export function stepDetail(step) {
  if (!step || step.type === 'wait') return '';
  if (step.type === 'handoff') return COPY.waitsForYou;
  const site = originHost(step.origin);
  if (step.type === 'goto') {
    const page = pageOf(step.url) || site;
    return stepLabel(step).endsWith(` ${page}`) ? '' : page; // "Open example.com" says it already
  }
  const target = step.type === 'if' ? step.condition?.target : step.target;
  const kind = COPY.kinds[step.type] ?? COPY.kinds[target?.tag];
  if (kind && site) return COPY.on(kind, site);
  return kind ?? site;
}
