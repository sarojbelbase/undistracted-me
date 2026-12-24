import { useSettingsStore } from '../../store/useSettingsStore';
import { SAME_AS_SETTINGS } from '../CalendarChoice';

/** '12h' or '24h': the clock's own choice, or the one in Settings. */
export function useClockFormat(value) {
  const inSettings = useSettingsStore((s) => s.clockFormat);
  const chosen = value === SAME_AS_SETTINGS ? inSettings : value;
  return chosen === '12h' ? '12h' : '24h';
}
