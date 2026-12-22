/**
 * Notch settings.
 *
 * The enable and behaviour rows, the drag-to-reorder module list with
 * per-module options, the hidden-host chips and a reset button.
 *
 * The content script and this tab both read module metadata from
 * `app/content/notchModel.js` (single source of truth).
 *
 * @since 5.2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import {
  BellFill,
  BookmarkStarFill,
  CalendarDateFill,
  CalendarEventFill,
  CheckCircleFill,
  ChevronDown,
  ClockFill,
  CloudSunFill,
  Grid3x3GapFill,
  HourglassSplit,
  LightningChargeFill,
  PlayFill,
  StopwatchFill,
  XLg,
} from '../../icons';
import { GLYPHS } from '../../icons/glyphs';
import { useSettingsStore } from '../../store';
import { useNotchHiddenHosts } from '../../hooks/useNotchHiddenHosts';
import { MODULE_REGISTRY, optionValue } from '../../content/notchModel';
import { MODULE_IDS, MODULE_OPTIONS, moreFrom } from '../../content/notchOptions';
import { SettingsRow } from '../ui/SettingsRow';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Toggle } from '../ui/Toggle';
import { Button } from '../ui/Button';
import { IconTile } from '../ui/IconTile';
import { EmptyState } from '../ui/EmptyState';
import { SortableList } from '../ui/SortableList';
import { EdgePicker } from '../ui/EdgePicker';
import { SettingsSection } from '../ui/SettingsSection';
import { IconButton } from '../ui/IconButton';

// The rain sound has no registry component: it is the focus-mode rain glyph, drawn
// from the same path data the notch uses so the tile and the notch match.
const RainGlyph = ({ size = 14, ...rest }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" {...rest}>
    <path d={GLYPHS.RainNoise[0].d} />
  </svg>
);

// Module id -> glyph. Each feature wears one icon everywhere: the notch's own
// glyph where it draws one, otherwise the icon of the widget it mirrors.
const MODULE_ICONS = {
  pomodoro: StopwatchFill,
  rain: RainGlyph,
  events: CalendarEventFill,
  tasks: CheckCircleFill,
  alerts: BellFill,
  media: PlayFill,
  budget: ClockFill,
  actions: LightningChargeFill,
  topSites: Grid3x3GapFill,
  date: CalendarDateFill,
  weather: CloudSunFill,
  bookmarks: BookmarkStarFill,
  countdown: HourglassSplit,
};

const TRIGGER_OPTIONS = [
  { label: 'Hover', value: 'hover' },
  { label: 'Click', value: 'click' },
];

const ALERTS_OPTIONS = [
  { label: 'Peek', value: 'peek' },
  { label: 'Dot only', value: 'dot' },
  { label: 'Off', value: 'off' },
];

const DENSITY_OPTIONS = [
  { label: 'Cozy', value: 'cozy' },
  { label: 'Compact', value: 'compact' },
];

/** One option control from `MODULE_OPTIONS`: a labelled toggle or segmented picker. */
function OptionControl({ spec, value, onChange }) {
  return (
    <div className="um-notch-opt">
      <span>{spec.label}</span>
      {spec.type === 'toggle' ? (
        <Toggle checked={!!value} onChange={onChange} ariaLabel={spec.label} />
      ) : (
        <SegmentedControl
          inline
          size="sm"
          ariaLabel={spec.label}
          options={spec.options}
          value={value}
          onChange={onChange}
        />
      )}
    </div>
  );
}

export const Notch = () => {
  const notchEnabled = useSettingsStore((s) => s.notchEnabled);
  const setNotchEnabled = useSettingsStore((s) => s.setNotchEnabled);
  const notchPosition = useSettingsStore((s) => s.notchPosition);
  const setNotchPosition = useSettingsStore((s) => s.setNotchPosition);
  const notchModules = useSettingsStore((s) => s.notchModules);
  const setNotchModules = useSettingsStore((s) => s.setNotchModules);
  const notchOptions = useSettingsStore((s) => s.notchOptions);
  const setNotchOptions = useSettingsStore((s) => s.setNotchOptions);
  const notchBehavior = useSettingsStore((s) => s.notchBehavior);
  const setNotchBehavior = useSettingsStore((s) => s.setNotchBehavior);
  const resetNotchLayout = useSettingsStore((s) => s.resetNotchLayout);
  const {
    hosts: hiddenHosts,
    clear: clearHiddenHosts,
    remove: removeHiddenHost,
  } = useNotchHiddenHosts();

  const [openId, setOpenId] = useState(null);
  const [flashId, setFlashId] = useState(null);

  const flashTimer = useRef(null);

  const active = notchModules.filter((id) => MODULE_REGISTRY[id]);
  const hidden = MODULE_IDS.filter((id) => !active.includes(id));

  // Index where "More" starts on a typical screen: persistent modules assumed
  // present, transient ones absent.
  const from = useMemo(
    () => moreFrom(active, notchOptions, notchBehavior.density),
    [active, notchOptions, notchBehavior.density],
  );

  // Clear the row flash timer on unmount.
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  const toggleModule = (id, on) => {
    if (on) {
      setNotchModules([...active, id]);
      setFlashId(id);
      clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setFlashId(null), 1000);
    } else {
      setNotchModules(active.filter((m) => m !== id));
      if (openId === id) setOpenId(null);
    }
  };

  // Reset module order, options and behaviour to defaults in one atomic store
  // write. Position is left alone.
  const resetLayout = () => {
    resetNotchLayout();
    setOpenId(null);
    setFlashId(null);
  };

  const hint =
    from >= active.length
      ? 'Everything fits in one row on a typical screen.'
      : `The first ${from} fit in one row on a typical screen. The rest wait under More.`;

  const renderRow = (id, handle, on, more) => {
    const meta = MODULE_REGISTRY[id];
    const Icon = MODULE_ICONS[id];
    const specs = MODULE_OPTIONS[id] || [];
    const expanded = openId === id && specs.length > 0;
    return (
      <>
        <div className="um-sort__item-row">
          {handle || <span className="um-sort__handle-spacer" />}
          <IconTile size="md" tone={on ? 'accent' : 'neutral'}>
            <Icon size={14} aria-hidden="true" />
          </IconTile>
          <span className="um-sort__name">
            <b>{meta.label}</b>
            <small>{meta.hint}</small>
          </span>
          {more && <span className="um-sort__tag">More</span>}
          {on && specs.length > 0 && (
            <IconButton
              size="sm"
              className="um-sort__ib"
              label={`${meta.label} options`}
              aria-expanded={expanded}
              onClick={() => setOpenId(expanded ? null : id)}
            >
              <ChevronDown size={11} aria-hidden="true" />
            </IconButton>
          )}
          <Toggle checked={on} onChange={(next) => toggleModule(id, next)} ariaLabel={meta.label} />
        </div>
        {on && specs.length > 0 && (
          <div className="um-notch-opts" data-open={expanded ? '' : undefined}>
            <div>
              <div className="um-notch-opts__inner">
                {specs.map((spec) => (
                  <OptionControl
                    key={spec.key}
                    spec={spec}
                    value={optionValue(notchOptions, id, spec.key)}
                    onChange={(value) => setNotchOptions(id, { [spec.key]: value })}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="settings-stack">
      <div className="settings-rows">
        <SettingsRow
          label="Notch"
          description="A slim bar on every website. It stays quiet until you hover it, and shows Look Away breaks."
        >
          <Toggle checked={notchEnabled} onChange={setNotchEnabled} ariaLabel="Notch" />
        </SettingsRow>

        {notchEnabled && (
          <>
            <SettingsRow label="Position" description="Which edge of the page it hangs from">
              <EdgePicker value={notchPosition} onChange={setNotchPosition} ariaLabel="Notch position" />
            </SettingsRow>

            <SettingsRow label="Open on" description="Hover waits a moment so a passing cursor does not open it">
              <SegmentedControl
                inline
                size="sm"
                ariaLabel="Open on"
                options={TRIGGER_OPTIONS}
                value={notchBehavior.trigger}
                onChange={(trigger) => setNotchBehavior({ trigger })}
              />
            </SettingsRow>

            <SettingsRow label="Alerts" description="Peek shows a note for a few seconds. Dot only never shows one by itself.">
              <SegmentedControl
                inline
                size="sm"
                ariaLabel="Alerts"
                options={ALERTS_OPTIONS}
                value={notchBehavior.alerts}
                onChange={(alerts) => setNotchBehavior({ alerts })}
              />
            </SettingsRow>

            <SettingsRow label="Density" description="Compact makes the strip 8 px slimmer">
              <SegmentedControl
                inline
                size="sm"
                ariaLabel="Density"
                options={DENSITY_OPTIONS}
                value={notchBehavior.density}
                onChange={(density) => setNotchBehavior({ density })}
              />
            </SettingsRow>
          </>
        )}
      </div>

      {notchEnabled && (
        <>
          <SettingsSection title="Modules">
            <p className="settings-intro">{hint}</p>
            {active.length === 0 ? (
              <div className="um-sort">
                <EmptyState
                  size="sm"
                  title="No modules enabled"
                  text="Turn a module on to add it to the strip."
                />
              </div>
            ) : (
              <SortableList
                ids={active}
                onReorder={setNotchModules}
                labelFor={(id) => MODULE_REGISTRY[id].label}
                flashId={flashId}
                itemAttrs={(id, i) => ({ 'data-more': i >= from ? '' : undefined })}
                renderItem={(id, { handle }) =>
                  renderRow(id, handle, true, active.indexOf(id) >= from)
                }
              />
            )}
            {hidden.length > 0 && (
              <div className="um-sort">
                <div className="um-notch-hidden">Hidden</div>
                {hidden.map((id) => (
                  <div key={id} className="um-sort__item" data-off="">
                    {renderRow(id, null, false, false)}
                  </div>
                ))}
              </div>
            )}
          </SettingsSection>

          {hiddenHosts.length > 0 && (
            <SettingsSection title="Hidden on">
              <div className="um-notch-chips">
                {hiddenHosts.map((host) => (
                  <span key={host} className="um-notch-chip">
                    {host}
                    <Button variant="bare"
                      type="button"
                      className="um-notch-chip__remove"
                      aria-label={`Show on ${host}`}
                      onClick={() => removeHiddenHost(host)}
                    >
                      <XLg size={9} aria-hidden="true" />
                    </Button>
                  </span>
                ))}
              </div>
              <div>
                <Button variant="secondary" size="sm" onClick={clearHiddenHosts}>
                  {`Show on all sites (${hiddenHosts.length})`}
                </Button>
              </div>
            </SettingsSection>
          )}

          <div className="settings-rows">
            <SettingsRow label="Defaults" description="Put modules, order and options back">
              <Button variant="secondary" size="sm" onClick={resetLayout}>
                Reset layout
              </Button>
            </SettingsRow>
          </div>
        </>
      )}
    </div>
  );
};

export default Notch;
