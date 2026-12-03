// ─── Labels ───────────────────────────────────────────────────────────────────

export const TRIGGER_LABELS = {
  manual: 'Manual',
  schedule: 'Schedule',
  profile: 'Profile',
  location: 'Location',
  battery: 'Battery',
  app: 'App',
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

export function actionSummary(action) {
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
