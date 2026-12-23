/**
 * Icons and one-line summaries for the Routines UI.
 *
 * The words live in copy.js. This file pairs them with an icon and builds the
 * sentences that a row, a template and the editor show, so all three say the
 * same thing about the same routine.
 *
 * @since 5.1.0
 */
import {
  PlayFill,
  ClockFill,
  PeopleFill,
  GeoAltFill,
  BatteryHalf,
  Globe,
  PaletteFill,
  Grid3x3GapFill,
  EyeFill,
  ArrowUpRightCircleFill,
  CollectionFill,
  BellFill,
  CloudFill,
  PipFill,
  PlayCircleFill,
} from '../../../icons';
import { BullseyeFillIcon } from '../../../assets/svg/BullseyeFillIcon';
import { CARD_STYLES } from '../../../theme/profiles';
import { ROUTINE_TRIGGER_TYPES, nextScheduleRun } from '../../../profiles/routines';
import { WEEKDAYS } from '../../ui/DayPicker';
import { ROUTINES_COPY as COPY } from './copy';

// ─── Tiles ────────────────────────────────────────────────────────────────────

const TRIGGER_ICONS = {
  manual: PlayFill,
  schedule: ClockFill,
  profile: PeopleFill,
  location: GeoAltFill,
  battery: BatteryHalf,
  app: Globe, // stored as "app", shown as Website
};

/** What can start a routine, for the picker. */
export const TRIGGER_OPTIONS = ROUTINE_TRIGGER_TYPES.map((type) => ({
  value: type,
  Icon: TRIGGER_ICONS[type],
  ...COPY.when.types[type],
}));

const ACTION_ICONS = {
  activateProfile: PeopleFill,
  setTheme: PaletteFill,
  applyLayout: Grid3x3GapFill,
  setWidgetVisibility: EyeFill,
  toggleFocusSetting: BullseyeFillIcon,
  openTab: ArrowUpRightCircleFill,
  openTabGroup: CollectionFill,
  runFlow: PlayCircleFill,
  notify: BellFill,
  fetchJson: CloudFill,
  embedUrl: PipFill,
};

/** What a routine can do, for the picker: the look first, then what it opens and shows. */
export const ACTION_OPTIONS = Object.keys(ACTION_ICONS).map((type) => ({
  value: type,
  Icon: ACTION_ICONS[type],
  label: COPY.then.types[type],
}));

export const actionIcon = (type) => ACTION_ICONS[type] ?? PlayFill;
export const actionLabel = (type) => COPY.then.types[type] ?? type;

// ─── Small formatters ─────────────────────────────────────────────────────────

/** "a", "a and b", "a, b and c". */
export function joinWords(words) {
  if (words.length < 2) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);
const upperFirst = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** A stored HH:mm in the clock format picked in Settings. */
export function timeLabel(time, clockFormat = '24h') {
  if (!time || clockFormat !== '12h') return time ?? '';
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "https://www.github.com/pulls" reads as "github.com". What cannot be read stays as typed. */
export function siteName(url) {
  const text = (url ?? '').trim();
  if (!text) return '';
  try {
    const { hostname } = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    return hostname.replace(/^www\./, '') || text;
  } catch {
    return text;
  }
}

/** "Every day", "Weekdays", "Weekends" or "Mon, Wed and Fri". */
export function daysLabel(days) {
  const W = COPY.summary.when;
  const picked = WEEKDAYS.filter((d) => (days ?? []).includes(d.value));
  const key = picked.map((d) => d.value).join('');
  if (key === '0123456') return W.everyDay;
  if (key === '12345') return W.weekdays;
  if (key === '06') return W.weekends;
  return joinWords(picked.map((d) => d.short));
}

// ─── Summaries ────────────────────────────────────────────────────────────────

/** When a routine runs, in a few words. */
export function triggerSummary(trigger, clockFormat) {
  const W = COPY.summary.when;
  switch (trigger?.type) {
    case 'schedule': {
      const days = daysLabel(trigger.days);
      if (!days) return W.noDays;
      return trigger.time ? W.at(days, timeLabel(trigger.time, clockFormat)) : W.noTime;
    }
    case 'profile':
      return W.profile;
    case 'location': {
      const city = trigger.city?.trim();
      return city ? W.city(city) : W.noCity;
    }
    case 'app': {
      const host = siteName(trigger.url);
      return host ? W.site(host) : W.noSite;
    }
    case 'battery': {
      if (!Number.isInteger(trigger.level)) return W.noLevel;
      const charging = trigger.charging === true ? W.charging : trigger.charging === false ? W.notCharging : '';
      return `${W.battery(trigger.level)}${charging}`;
    }
    default:
      return W.manual;
  }
}

const nameOf = (list, id) => (Array.isArray(list) ? list.find((item) => item.id === id)?.name : '') ?? '';

/** "Cocoa, dark mode and glass style", or '' when a theme action changes nothing. */
function themeWords(params) {
  const T = COPY.summary.then;
  const style = CARD_STYLES.find((c) => c.id === params.cardStyle)?.label;
  return joinWords(
    [params.accent && T.accent(params.accent), T.mode[params.mode], style && T.cards(style.toLowerCase())].filter(Boolean),
  );
}

/** What one action is set to, for the line under its name. '' while it is not filled in. */
export function actionDetail(action, flows, profiles) {
  const p = action?.params ?? {};
  const T = COPY.summary.then;
  switch (action?.type) {
    case 'activateProfile':
      return nameOf(profiles, p.profileId);
    case 'applyLayout': {
      const name = nameOf(profiles, p.fromProfileId);
      return name ? T.layoutFrom(name) : '';
    }
    case 'setTheme':
      return upperFirst(themeWords(p));
    case 'setWidgetVisibility': {
      const n = (p.instanceIds ?? []).length;
      if (n === 0) return '';
      return p.show !== false ? T.showWidgets(n) : T.hideWidgets(n);
    }
    case 'toggleFocusSetting': {
      const panel = COPY.focusKeys[p.key] ?? p.key;
      if (!panel) return '';
      return p.value ? T.focusOn(panel) : T.focusOff(panel);
    }
    case 'openTabGroup': {
      const n = (p.urls ?? []).length;
      return n > 0 ? T.tabs(n) : '';
    }
    case 'openTab':
    case 'fetchJson':
    case 'embedUrl':
      return siteName(p.url);
    case 'runFlow':
      return nameOf(flows, p.flowId);
    case 'notify':
      return p.title?.trim() || p.body?.trim() || '';
    default:
      return '';
  }
}

/** One action as a short sentence part: `Switch to Work`, `Send "Work time"`. */
export function actionSummary(action, flows, profiles) {
  if (!action) return '';
  const T = COPY.summary.then;
  const p = action.params ?? {};
  const detail = actionDetail(action, flows, profiles);
  if (!detail) return actionLabel(action.type);
  switch (action.type) {
    case 'activateProfile':
      return T.profile(detail);
    case 'applyLayout':
      return T.layout(nameOf(profiles, p.fromProfileId));
    case 'setTheme':
      return T.theme(themeWords(p));
    case 'toggleFocusSetting': {
      const panel = COPY.focusKeys[p.key] ?? p.key;
      return p.value ? T.turnOn(panel) : T.turnOff(panel);
    }
    case 'openTab':
    case 'openTabGroup':
      return T.open(detail);
    case 'runFlow':
      return T.flow(detail);
    case 'notify':
      return T.send(detail);
    case 'fetchJson':
      return T.data(detail);
    case 'embedUrl':
      return T.page(detail);
    default:
      return detail;
  }
}

/** Everything a routine does: `Switch to Work and send "Work time"`. */
export function actionsSummary(actions, flows, profiles) {
  if (!actions?.length) return COPY.summary.nothing;
  const all = actions.map((action) => actionSummary(action, flows, profiles));
  const shown = all.length > 3 ? [...all.slice(0, 2), COPY.summary.more(all.length - 2)] : all;
  return joinWords([shown[0], ...shown.slice(1).map(lowerFirst)]);
}

/** The line under a routine's name: when it runs, then what it does. */
export function routineSummary(routine, { flows, profiles, clockFormat } = {}) {
  return `${triggerSummary(routine.trigger, clockFormat)}. ${actionsSummary(routine.actions, flows, profiles)}`;
}

/** Whether a trigger has what it needs to ever fire. */
function triggerReady(trigger, now) {
  switch (trigger?.type) {
    case 'schedule':
      return Boolean(nextScheduleRun(trigger, now));
    case 'location':
      return Boolean(trigger.city?.trim());
    case 'app':
      return Boolean(siteName(trigger.url));
    case 'battery':
      return Number.isInteger(trigger.level);
    default:
      return true;
  }
}

function nextRunText(trigger, clockFormat, now) {
  const S = COPY.status;
  const next = nextScheduleRun(trigger, now);
  const time = timeLabel(trigger.time, clockFormat);
  const midnight = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const daysAway = Math.round((midnight(next) - midnight(now)) / 86_400_000);
  if (daysAway === 0) return S.today(time);
  if (daysAway === 1) return S.tomorrow(time);
  return S.later(WEEKDAYS[next.getDay()].short, time);
}

/**
 * How a routine stands right now, as `{ text, tone }`: off, what is missing, the
 * next run or the last one.
 */
export function runStatus({ routine, lastRunAt, ageLabel, clockFormat, now = new Date() }) {
  const S = COPY.status;
  const { trigger, actions } = routine;
  if (routine.enabled === false) return { text: S.off };
  if (!actions?.length || !triggerReady(trigger, now)) return { text: S.unfinished, tone: 'warn' };
  if (trigger?.type === 'schedule') return { text: nextRunText(trigger, clockFormat, now) };
  return { text: lastRunAt ? S.ran(ageLabel) : S.never };
}
