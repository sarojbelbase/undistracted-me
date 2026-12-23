/**
 * Tells the running page that something in storage was changed for it, by another
 * tab or by sync. One place, so every store hears of both the same way.
 *
 * The browser sends `storage` to the other tabs only. After its own write, sync
 * sends the same event here (see live.js).
 */
import { useSettingsStore } from '../store/useSettingsStore';
import { useRoutinesStore } from '../profiles/useRoutinesStore';
import { STORAGE_KEYS } from '../constants/storageKeys';

const FOCUS_BACKGROUND = new Set([
  'fm_bg_source', 'fm_custom_bg_url', 'fm_orb_palette_id', 'fm_selected_photo_id',
]);
const EXPENSES = 'expense_data_';

const say = (name, detail) => globalThis.dispatchEvent(new CustomEvent(name, { detail }));

function onStorage({ key }) {
  if (!key) return;
  if (key === STORAGE_KEYS.SETTINGS) useSettingsStore.persist.rehydrate();
  else if (key === STORAGE_KEYS.ROUTINES) useRoutinesStore.getState().reload();
  else if (key === STORAGE_KEYS.WIDGET_INSTANCES) say('um:notes_changed');
  else if (key === STORAGE_KEYS.COUNTDOWN_EVENTS || key.startsWith(STORAGE_KEYS.countdownPinned(''))) {
    say('countdown_events_changed');
  } else if (key === 'birthdays_manual') say('manual_birthdays_changed');
  else if (FOCUS_BACKGROUND.has(key)) say('focus_mode_changed');
  else if (key.startsWith(EXPENSES)) say('expense_data_changed', { widgetId: key.slice(EXPENSES.length) });
}

let started = false;
export function initBridge() {
  if (started) return;
  started = true;
  globalThis.addEventListener('storage', onStorage);
}
