/**
 * Labels and metadata for the Routines UI.
 *
 * Shared maps for the trigger tiles, action chips, Focus Mode keys, weekdays
 * and the one-line summaries shown on a routine row. Kept separate from the
 * components so the list, the editor and the chips all read the same strings.
 *
 * @since 5.1.0
 */
import {
  PlayFill,
  ClockFill,
  PeopleFill,
  GeoAltFill,
  BatteryHalf,
  CursorFill,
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

// ─── Labels ───────────────────────────────────────────────────────────────────

export const TRIGGER_LABELS = {
  manual: 'Manual',
  schedule: 'Schedule',
  profile: 'Profile',
  location: 'Location',
  battery: 'Battery',
  app: 'Website',
};

export const TRIGGER_META = {
  manual: { Icon: PlayFill, label: 'Manual', hint: 'Run it yourself' },
  schedule: { Icon: ClockFill, label: 'Schedule', hint: 'At a set time' },
  profile: { Icon: PeopleFill, label: 'Profile', hint: 'When this profile turns on' },
  location: { Icon: GeoAltFill, label: 'Location', hint: 'When you are in a city' },
  battery: { Icon: BatteryHalf, label: 'Battery', hint: 'When charge runs low' },
  app: { Icon: CursorFill, label: 'Website', hint: 'When a site opens' }, // type stays "app", label says Website
};

export const ACTION_META = {
  activateProfile: { Icon: PeopleFill, group: 'Profile and look', label: 'Activate a profile' },
  setTheme: { Icon: PaletteFill, group: 'Profile and look', label: 'Change theme' },
  applyLayout: { Icon: Grid3x3GapFill, group: 'Profile and look', label: 'Apply a widget layout' },
  setWidgetVisibility: { Icon: EyeFill, group: 'Profile and look', label: 'Show or hide widgets' },
  toggleFocusSetting: { Icon: BullseyeFillIcon, group: 'Focus', label: 'Toggle a Focus setting' },
  openTab: { Icon: ArrowUpRightCircleFill, group: 'Open', label: 'Open a tab' },
  openTabGroup: { Icon: CollectionFill, group: 'Open', label: 'Open a tab group' },
  notify: { Icon: BellFill, group: 'Inform', label: 'Send a notification' },
  fetchJson: { Icon: CloudFill, group: 'Inform', label: 'Fetch JSON' },
  embedUrl: { Icon: PipFill, group: 'Inform', label: 'Embed a URL' },
  runFlow: { Icon: PlayCircleFill, group: 'Flows', label: 'Run a flow' },
};

export const FOCUS_KEY_LABELS = {
  searchBar: 'Search bar',
  tasks: 'Tasks',
  pomodoro: 'Pomodoro',
  event: 'Calendar events',
  occasion: 'Occasions',
  stock: 'Stocks',
  spotify: 'Spotify',
};

export const WEEKDAYS = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function weekdayLabel(days) {
  if (!days?.length) return 'no days';
  return days.map((d) => WEEKDAYS.find((w) => w.value === d)?.label ?? d).join(', ');
}

export function triggerSummary(trigger) {
  if (!trigger || trigger.type === 'manual') return 'Manual';
  if (trigger.type === 'profile') return 'When profile activates';
  if (trigger.type === 'location') return `When in ${trigger.city?.trim() || '…'}`;
  if (trigger.type === 'app') {
    const host = (trigger.url ?? '').trim();
    return host ? `When ${host} opens` : 'When a website opens';
  }
  if (trigger.type === 'battery') {
    const level = Number.isInteger(trigger.level) ? trigger.level : '?';
    const charging =
      trigger.charging === true
        ? ' while charging'
        : trigger.charging === false
          ? ' while not charging'
          : '';
    return `When battery ≤ ${level}%${charging}`;
  }
  return `${trigger.time ?? '--:--'} on ${weekdayLabel(trigger.days)}`;
}

export function actionSummary(action, flows = []) {
  if (!action) return '';
  const p = action.params ?? {};
  switch (action.type) {
    case 'activateProfile':
      return 'Activate a profile';
    case 'setWidgetVisibility':
      return `${p.show !== false ? 'Show' : 'Hide'} ${(p.instanceIds ?? []).length} widget(s)`;
    case 'applyLayout':
      return 'Apply a widget layout';
    case 'setTheme':
      return 'Change theme';
    case 'notify':
      return p.title || 'Notify';
    case 'toggleFocusSetting':
      return `${FOCUS_KEY_LABELS[p.key] ?? p.key} ${p.value ? 'on' : 'off'}`;
    case 'fetchJson':
      return p.url || 'Fetch JSON';
    case 'embedUrl':
      return p.url || 'Embed a URL';
    case 'runFlow': {
      const list = Array.isArray(flows) ? flows : [];
      const flow = list.find((f) => f.id === p.flowId);
      return flow ? `Run "${flow.name}"` : 'Run a flow';
    }
    case 'openTab':
      return p.url ? `Open ${p.url}` : 'Open a tab';
    case 'openTabGroup': {
      const n = (p.urls ?? []).length;
      return `Open ${n} tab${n === 1 ? '' : 's'} in a group`;
    }
    default:
      return action.type;
  }
}
