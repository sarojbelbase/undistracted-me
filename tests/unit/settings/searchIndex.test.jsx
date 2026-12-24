/**
 * Settings search: the matcher, and the promise that the index and the settings
 * on screen are the same list. Every tab is rendered in the real dialog, once
 * with every optional setting showing and once with all of them hidden.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { Settings } from '../../../app/components/Settings';
import { COPY } from '../../../app/components/settings/copy';
import { SETTINGS_INDEX, buildIndex, searchSettings } from '../../../app/components/settings/searchIndex';
import { SETTINGS_GROUPS, SETTINGS_TABS, FOOT_START_INDEX, resolveSettingsTarget } from '../../../app/components/settings/settingsTabs';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys';
import { useSettingsStore } from '../../../app/store';
import { homeProfile } from '../../../app/profiles/registry';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';
import { useGoogleAccountStore } from '../../../app/store/useGoogleAccountStore';

const initialState = useSettingsStore.getState();

/** Show, or hide, every setting that depends on another one. */
function arrange(on) {
  const local = on
    ? {
        [STORAGE_KEYS.MCP]: { enabled: true, token: '', allowWrites: false, groups: {} },
        [STORAGE_KEYS.MCP_ACTIVITY]: [{ tool: 'list_blocked_sites', time: Date.now(), ok: true }],
        [STORAGE_KEYS.NOTCH_HIDDEN_HOSTS]: ['example.com'],
      }
    : {};
  globalThis.chrome = {
    storage: {
      local: {
        get: (key) => Promise.resolve({ [key]: local[key] }),
        set: () => Promise.resolve(),
        remove: () => Promise.resolve(),
      },
      onChanged: { addListener: () => {}, removeListener: () => {} },
    },
  };
  if (on) globalThis.chrome.identity = { launchWebAuthFlow: () => {} };
  useGoogleAccountStore.setState({ connected: on });
  useProfilesStore.setState({ profiles: [{ ...homeProfile(), account: on ? { email: 'sam@gmail.com' } : null }] });
  useSettingsStore.setState({
    lookAwayEnabled: on,
    notchEnabled: on,
    notificationsEnabled: on,
    mailUnread: on ? 'inbox' : 'off',
    focusSearchBar: on,
    focusTasks: on,
    focusBg: { type: on ? 'photo' : 'same', url: null },
  });
}

const panel = () => screen.getByRole('tabpanel');
const row = (id) => panel().querySelector(`[data-setting="${id}"]`);
const anchorsOnScreen = () => [...panel().querySelectorAll('.settings-body [data-setting]')].map((el) => el.dataset.setting).sort();
const entriesOf = (tab) => SETTINGS_INDEX.filter((entry) => entry.tab === tab.id && entry.id);

describe('the index matches the settings on screen', () => {
  // Rows with nothing to set: a pointer to another tab, a live status and the
  // memory readings (found through the group's own entry).
  const NOT_A_SETTING = [
    'Google Tasks', 'Status',
    'This tab', 'All new tabs', 'Background helper', 'Open tabs', 'Saved here', 'This computer',
  ];

  afterEach(() => {
    cleanup(); // first: the tabs still read chrome when they unmount
    vi.restoreAllMocks();
    delete globalThis.chrome;
    useSettingsStore.setState(initialState, true);
  });

  // Each widget style shows its own color setting: the accent in Paper, the highlight in Retro.
  const SHOWN = SETTINGS_TABS.flatMap((tab) => (tab.id === 'appearance'
    ? [{ ...tab, not: 'highlight' }, { ...tab, label: 'Appearance in Retro', cardStyle: 'retro', not: 'accent' }]
    : [tab]));

  it.each(SHOWN)('$label: every setting is indexed and every entry exists', async (tab) => {
    arrange(true);
    if (tab.cardStyle) useSettingsStore.getState().setCardStyle(tab.cardStyle);
    const entries = entriesOf(tab).filter((entry) => entry.id !== tab.not);
    render(<Settings initialTab={tab.id} onClose={() => {}} />);
    await waitFor(() => {
      expect(anchorsOnScreen()).toEqual(entries.map((entry) => entry.id).sort());
      expect(panel().querySelector('.settings-panel').childElementCount).toBeGreaterThan(0);
    });
    for (const { id, label } of entries) {
      // `title` is the shorter name a screen shows ("Blocked" under "Blocked sites").
      expect(row(id).textContent).toContain(COPY[tab.id].rows[id].title ?? label);
    }
    const rows = [...panel().querySelectorAll('.settings-row:not([data-setting]) .settings-row__label')];
    expect(rows.map((el) => el.textContent).filter((label) => !NOT_A_SETTING.includes(label))).toEqual([]);
  });

  // In Solid the background, the accent and the highlight are all gone.
  const BARE = SETTINGS_TABS.concat({ ...SETTINGS_TABS.find((tab) => tab.id === 'appearance'), label: 'Appearance in Solid', cardStyle: 'solid' });

  it.each(BARE)('$label: a hidden setting has a place to land', async (tab) => {
    arrange(false);
    if (tab.cardStyle) useSettingsStore.getState().setCardStyle(tab.cardStyle);
    render(<Settings initialTab={tab.id} onClose={() => {}} />);
    await waitFor(() => {
      const lost = entriesOf(tab).filter(({ id, fallback }) => !row(id) && !(fallback && row(fallback)));
      expect(lost.map((entry) => entry.key)).toEqual([]);
    });
  });

  it('has no duplicate entry and a description for each', () => {
    const keys = SETTINGS_INDEX.map((entry) => entry.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(SETTINGS_INDEX.filter((entry) => !entry.label || !entry.description)).toEqual([]);
  });
});

describe('searchSettings', () => {
  const labels = (query) => searchSettings(query).map((entry) => entry.label);

  it.each([
    // by label
    ['theme', 'Theme'],
    ['Reset lay', 'Reset layout'],
    // by the name it used to have
    ['  STRICT  blocking ', 'Lock the list'],
    ['mirror canvas', 'Background'],
    ['nepse', 'Stocks'],
    // by what people call it
    ['dark mode', 'Theme'],
    ['wallpaper', 'Background'],
    ['photos', 'Background'],
    ['eye strain', 'Look Away'],
    ['remind every', 'Look Away'],
    ['launch mode', 'New tab opens on'],
    ['custom url', 'Background'],
    ['am pm', 'Clock'],
    ['bikram', 'Calendar'],
    ['delete everything', 'Reset all settings'],
    ['mcp', 'AI access'],
    ['block a website', 'Blocked sites'],
    // as a sentence
    ['how do I turn off notifications', 'Notifications'],
    ['change my background', 'Background'],
  ])('"%s" finds %s first', (query, label) => {
    expect(labels(query)[0]).toBe(label);
  });

  it('finds every tab by its name, from the first letters on', () => {
    for (const { id, label } of SETTINGS_TABS) {
      expect([label, searchSettings(label)[0].tab]).toEqual([label, id]);
      expect([label, searchSettings(label.slice(0, 4))[0].tab]).toEqual([label, id]);
    }
  });

  it('needs every word to match, from the start of a word', () => {
    expect(labels('backup')).toEqual(['Export', 'Import', 'Accounts & data']);
    expect(labels('backup zebra')).toEqual([]);
    expect(labels('heme')).toEqual([]);
  });

  it('returns nothing for an empty query, punctuation or filler words', () => {
    for (const query of ['', '   ', '?!', 'zebra', undefined]) expect(searchSettings(query)).toEqual([]);
  });

  it('puts a label above a description and keeps the tab order for equals', () => {
    const index = buildIndex({
      a: { tab: { label: 'First' }, rows: { one: { label: 'Sound', hint: 'Nothing here' }, two: { label: 'Other', hint: 'About the volume' } } },
      b: { tab: { label: 'Second' }, rows: { three: { label: 'Volume', hint: 'Loudness' } } },
    }, [{ id: 'a', label: 'First' }, { id: 'b', label: 'Second' }]);
    expect(searchSettings('volume', index).map((entry) => entry.id)).toEqual(['three', 'two']);
    expect(searchSettings('first', index).map((entry) => entry.id)).toEqual(['one', 'two']);
  });

  it('takes the second line from the hint, else the options, else the tab', () => {
    const options = [{ value: 'a', label: 'Loud' }, { value: 'b', label: 'Quiet' }];
    const index = buildIndex({
      sound: {
        tab: { label: 'Sound', hint: 'What you hear', keywords: 'audio' },
        rows: {
          hinted: { label: 'Bell', hint: 'Rings when done', options },
          perOption: { label: 'Level', hint: { a: 'Very loud', b: 'Very quiet' }, options, needs: 'hinted' },
          fact: { label: 'Microphone', hintFact: 'Never recorded' },
          bare: { label: 'Speaker' },
        },
      },
    }, [{ id: 'sound', label: 'Sound' }]);
    expect(index.map((entry) => [entry.id, entry.description, entry.fallback])).toEqual([
      [null, 'What you hear', null],
      ['hinted', 'Rings when done', null],
      ['perOption', 'Loud, Quiet', 'hinted'],
      ['fact', 'Never recorded', null],
      ['bare', 'Sound', null],
    ]);
    // A tab with no search words of its own is not listed.
    expect(buildIndex({ a: { tab: { label: 'A' } } }, [{ id: 'a', label: 'A' }])).toEqual([]);
  });
});

describe('resolveSettingsTarget', () => {
  it('passes a tab id through', () => {
    for (const { id } of SETTINGS_TABS) expect(resolveSettingsTarget(id)).toEqual({ tab: id, setting: null });
  });

  it.each([
    ['dateTime', 'general', 'calendar'],
    ['lookAway', 'general', 'look-away'],
    ['data', 'accounts', 'sync'],
    ['privacy', 'about', 'permissions'],
  ])('sends the old id %s to %s', (id, tab, setting) => {
    expect(resolveSettingsTarget(id)).toEqual({ tab, setting });
    expect(SETTINGS_INDEX.some((entry) => entry.tab === tab && entry.id === setting)).toBe(true);
  });

  it('falls back to General', () => {
    expect(resolveSettingsTarget('gone')).toEqual({ tab: 'general', setting: null });
    expect(resolveSettingsTarget()).toEqual({ tab: 'general', setting: null });
  });

  it('keeps the tabs of a group together, the unnamed group last', () => {
    const groups = SETTINGS_TABS.map((tab) => tab.group);
    const runs = groups.filter((group, i) => group !== groups[i - 1]);
    expect(runs).toEqual([...Object.keys(SETTINGS_GROUPS), 'you']);
    expect(SETTINGS_TABS[FOOT_START_INDEX].id).toBe('profiles');
  });
});
