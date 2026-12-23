/**
 * The Settings map: which tabs exist, what each group is for and where a link
 * to a tab lands. Pure data, shared by the dialog, the search index and tests.
 * The names come from the copy files (copy/index.js).
 *
 * Tabs are grouped by where a setting takes effect, because that is the one
 * thing people know when they come looking for it:
 *   newTab      the page behind this dialog
 *   browsing    every other website
 *   automation  things that run for you
 * The foot of the rail (no group name) is about you: your accounts and data,
 * and what the extension is allowed to do.
 */
import { PROFILES_ENABLED_DEFAULT } from '../../profiles/defaults';
import { DEFAULT_SETTINGS_TAB } from '../../hooks/useSettingsPanel';
import { COPY } from './copy';
import { shell } from './copy/shell';

export const SETTINGS_GROUPS = shell.groups;

const tab = (id, group) => ({ id, group, label: COPY[id].tab.label });

export const SETTINGS_TABS = [
  tab('general', 'newTab'),
  tab('appearance', 'newTab'),
  tab('widgets', 'newTab'),
  tab('focusMode', 'newTab'),
  tab('blockedSites', 'browsing'),
  tab('notch', 'browsing'),
  tab('notifications', 'browsing'),
  ...(PROFILES_ENABLED_DEFAULT
    ? [
        tab('profiles', 'automation'),
        tab('routines', 'automation'),
        tab('flows', 'automation'),
      ]
    : []),
  tab('ai', 'automation'),
  tab('accounts', 'you'),
  tab('about', 'you'),
];

/** Index of the first tab pinned to the foot of the rail. */
export const FOOT_START_INDEX = SETTINGS_TABS.findIndex((t) => t.group === 'you');

/**
 * Ids that used to be tabs, or that name one setting. Links written against
 * them keep working and land on the setting itself.
 */
const ALIASES = {
  dateTime: { tab: 'general', setting: 'calendar' },
  lookAway: { tab: 'general', setting: 'look-away' },
  data: { tab: 'accounts', setting: 'sync' },
  privacy: { tab: 'about', setting: 'permissions' },
};

/**
 * Turn whatever a caller passed (a tab id, an old tab id, nothing) into a tab
 * and, when the id names one, the setting to land on.
 *
 * @param {string} [id]
 * @returns {{ tab: string, setting: string | null }}
 */
export function resolveSettingsTarget(id) {
  if (SETTINGS_TABS.some((t) => t.id === id)) return { tab: id, setting: null };
  return { ...(ALIASES[id] ?? { tab: DEFAULT_SETTINGS_TAB, setting: null }) };
}
