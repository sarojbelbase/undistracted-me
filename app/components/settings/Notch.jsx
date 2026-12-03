/**
 * Notch: the Notch dock settings.
 *
 * Enable, edge and hidden-site controls are shared <SettingsRow> entries. The
 * module list below them is ordered by the persisted `notchModules` array:
 * enabled modules first (in order), then any disabled modules so they can be
 * restored. Reordering and enabling/disabling both go through
 * `setNotchModules`, which keeps the content script in sync.
 *
 * @since 5.2.0
 */

import {
  AlarmFill,
  ArrowDown,
  ArrowUp,
  ArrowUpRightCircleFill,
  BellFill,
  BookmarkFill,
  Calendar2DateFill,
  CheckCircleFill,
  CloudSunFill,
  Grid3x3GapFill,
} from 'react-bootstrap-icons';
import { useSettingsStore } from '../../store';
import { useNotchHiddenHosts } from '../../hooks/useNotchHiddenHosts';
import { SettingsRow } from '../ui/SettingsRow';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Toggle } from '../ui/Toggle';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { IconTile } from '../ui/IconTile';
import { SectionLabel } from './profileVisuals';

const NOTCH_POSITION_OPTIONS = [
  { label: 'Top', value: 'top' },
  { label: 'Bottom', value: 'bottom' },
  { label: 'Left', value: 'left' },
  { label: 'Right', value: 'right' },
];

// Module ids map to a sentence-case label and a filled 14px glyph.
const NOTCH_MODULE_META = {
  date: { label: 'Nepali date', icon: Calendar2DateFill },
  weather: { label: 'Weather', icon: CloudSunFill },
  pomodoro: { label: 'Pomodoro', icon: AlarmFill },
  topSites: { label: 'Top sites', icon: Grid3x3GapFill },
  actions: { label: 'Quick actions', icon: ArrowUpRightCircleFill },
  tasks: { label: 'Tasks', icon: CheckCircleFill },
  events: { label: 'Events', icon: BellFill },
  bookmarks: { label: 'Bookmarks', icon: BookmarkFill },
};

const MODULE_IDS = Object.keys(NOTCH_MODULE_META);

export const Notch = () => {
  const notchEnabled = useSettingsStore((s) => s.notchEnabled);
  const setNotchEnabled = useSettingsStore((s) => s.setNotchEnabled);
  const notchPosition = useSettingsStore((s) => s.notchPosition);
  const setNotchPosition = useSettingsStore((s) => s.setNotchPosition);
  const notchModules = useSettingsStore((s) => s.notchModules);
  const setNotchModules = useSettingsStore((s) => s.setNotchModules);
  const { hosts: notchHiddenHosts, clear: clearNotchHiddenHosts } = useNotchHiddenHosts();

  const activeModules = notchModules.filter((id) => NOTCH_MODULE_META[id]);
  // Disabled modules trail the active list so the toggle can bring them back.
  const inactiveModules = MODULE_IDS.filter((id) => !activeModules.includes(id));
  const orderedModules = [...activeModules, ...inactiveModules];

  const moveModule = (id, direction) => {
    const from = activeModules.indexOf(id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= activeModules.length) return;
    const next = [...activeModules];
    [next[from], next[to]] = [next[to], next[from]];
    setNotchModules(next);
  };

  const toggleModule = (id, enabled) => {
    if (enabled) {
      if (!activeModules.includes(id)) setNotchModules([...activeModules, id]);
    } else {
      setNotchModules(activeModules.filter((active) => active !== id));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>

      <SettingsRow
        label="Notch"
        description="A slim dock on every website with your profile, quick sites and save and watch buttons"
      >
        <Toggle checked={notchEnabled} onChange={setNotchEnabled} ariaLabel="Notch" />
      </SettingsRow>

      {notchEnabled && (
        <SettingsRow
          label="Notch position"
          description="Where the notch sits on the page"
        >
          <SegmentedControl
            inline
            size="sm"
            ariaLabel="Notch position"
            options={NOTCH_POSITION_OPTIONS}
            value={notchPosition}
            onChange={setNotchPosition}
          />
        </SettingsRow>
      )}

      {notchEnabled && notchHiddenHosts.length > 0 && (
        <SettingsRow
          label="Hidden on"
          description="Sites where you hid the notch"
        >
          <Button variant="secondary" size="sm" onClick={clearNotchHiddenHosts}>
            {`Show on all sites (${notchHiddenHosts.length})`}
          </Button>
        </SettingsRow>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
        <SectionLabel>Modules</SectionLabel>
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 12,
          border: '1px solid var(--card-border)',
          overflow: 'hidden',
        }}>
          {orderedModules.map((id, index) => {
            const meta = NOTCH_MODULE_META[id];
            const Icon = meta.icon;
            const enabled = activeModules.includes(id);
            const isFirst = index === 0;
            const isLast = index === activeModules.length - 1;
            return (
              <div
                key={id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '9px 12px',
                  background: 'var(--panel-bg)',
                  borderBottom: index === orderedModules.length - 1
                    ? 'none'
                    : '1.5px solid var(--w-divider)',
                }}
              >
                <IconTile size="md" tone={enabled ? 'accent' : 'neutral'}>
                  <Icon size={14} aria-hidden="true" />
                </IconTile>
                <p style={{
                  flex: 1, minWidth: 0, margin: 0,
                  fontSize: 11.5, fontWeight: 600, lineHeight: 1.2,
                  color: enabled ? 'var(--w-ink-2)' : 'var(--w-ink-4)',
                }}>
                  {meta.label}
                </p>
                <IconButton
                  label={`Move ${meta.label} up`}
                  size="sm"
                  disabled={!enabled || isFirst}
                  onClick={() => moveModule(id, -1)}
                >
                  <ArrowUp size={13} />
                </IconButton>
                <IconButton
                  label={`Move ${meta.label} down`}
                  size="sm"
                  disabled={!enabled || isLast}
                  onClick={() => moveModule(id, 1)}
                >
                  <ArrowDown size={13} />
                </IconButton>
                <Toggle
                  checked={enabled}
                  onChange={(next) => toggleModule(id, next)}
                  ariaLabel={meta.label}
                />
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
};

export default Notch;
