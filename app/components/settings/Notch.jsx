/**
 * Notch settings.
 *
 * The enable and behaviour rows, the drag-to-reorder module list with
 * per-module options, the hidden-host chips and a reset button.
 *
 * The content script and this tab both read module metadata from
 * `app/content/notchModel.js` (single source of truth). The words are in
 * `copy/notch.js`, so they never ship to websites.
 *
 * @since 5.2.0
 */

import { useEffect, useRef, useState } from 'react';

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
import { notch } from './copy/notch';
import { rowProps } from './copy/read';

const { rows, text } = notch;
const openOn = rows['notch-open-on'];
const alerts = rows['notch-alerts'];
const density = rows['notch-density'];
const hiddenOn = rows['notch-hidden-on'];
const reset = rows['notch-reset'];
const itemRow = (id) => rows[`notch-module-${id}`];

// The copy file names two option controls by what they say, not by their key.
const OPTION_WORDS = { start: 'idle', format: 'dates' };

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

/** One option control from `MODULE_OPTIONS`: a labelled toggle or segmented picker. */
function OptionControl({ spec, value, onChange }) {
  const words = text.options[OPTION_WORDS[spec.key] ?? spec.key];
  const label = typeof words === 'string' ? words : words.label;
  return (
    <div className="um-notch-opt">
      <span>{label}</span>
      {spec.type === 'toggle' ? (
        <Toggle checked={!!value} onChange={onChange} ariaLabel={label} />
      ) : (
        <SegmentedControl
          inline
          size="sm"
          ariaLabel={label}
          options={spec.options ?? words.options}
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

  // `from`: index where "More" starts on a typical screen, with persistent modules
  // assumed present and transient ones absent. The page tools keep the first place in
  // the notch, so they are not in the list to sort.
  const tools = active.includes('actions');
  const items = active.filter((id) => id !== 'actions');
  const firstMore = active[moreFrom(active, notchOptions, notchBehavior.density)];
  const from = firstMore ? items.indexOf(firstMore) : items.length;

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

  const renderRow = (id, handle, on, more) => {
    const { label, hint } = itemRow(id);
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
            <b>{label}</b>
            {hint && <small>{hint}</small>}
          </span>
          {more && <span className="um-sort__tag">{text.more}</span>}
          {on && specs.length > 0 && (
            <IconButton
              size="sm"
              className="um-sort__ib"
              label={text.itemOptions.aria(label)}
              aria-expanded={expanded}
              onClick={() => setOpenId(expanded ? null : id)}
            >
              <ChevronDown size={11} aria-hidden="true" />
            </IconButton>
          )}
          <Toggle checked={on} onChange={(next) => toggleModule(id, next)} ariaLabel={label} />
        </div>
        {on && specs.length > 0 && (
          // Closed options stay out of the tab order and the accessibility tree.
          <div className="um-notch-opts" data-open={expanded ? '' : undefined} inert={!expanded}>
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
        <SettingsRow {...rowProps(rows, 'notch')}>
          <Toggle checked={notchEnabled} onChange={setNotchEnabled} ariaLabel={rows.notch.label} />
        </SettingsRow>

        {notchEnabled && (
          <>
            <SettingsRow {...rowProps(rows, 'notch-position')}>
              <EdgePicker value={notchPosition} onChange={setNotchPosition} ariaLabel={rows['notch-position'].aria} />
            </SettingsRow>

            <SettingsRow {...rowProps(rows, 'notch-open-on', notchBehavior.trigger)}>
              <SegmentedControl
                inline
                size="sm"
                ariaLabel={openOn.label}
                options={openOn.options}
                value={notchBehavior.trigger}
                onChange={(trigger) => setNotchBehavior({ trigger })}
              />
            </SettingsRow>

            <SettingsRow {...rowProps(rows, 'notch-alerts', notchBehavior.alerts)}>
              <SegmentedControl
                inline
                size="sm"
                ariaLabel={alerts.label}
                options={alerts.options}
                value={notchBehavior.alerts}
                onChange={(next) => setNotchBehavior({ alerts: next })}
              />
            </SettingsRow>

            <SettingsRow {...rowProps(rows, 'notch-density', notchBehavior.density)}>
              <SegmentedControl
                inline
                size="sm"
                ariaLabel={density.label}
                options={density.options}
                value={notchBehavior.density}
                onChange={(next) => setNotchBehavior({ density: next })}
              />
            </SettingsRow>
          </>
        )}
      </div>

      {notchEnabled && (
        <>
          <SettingsSection title={text.items}>
            {from < items.length && <p className="settings-intro">{text.someFit(from)}</p>}
            {tools && (
              <div className="um-sort">
                <div
                  className={`um-sort__item${flashId === 'actions' ? ' um-sort__item--flash' : ''}`}
                  data-setting="notch-module-actions"
                >
                  {renderRow('actions', null, true, false)}
                </div>
              </div>
            )}
            {active.length === 0 ? (
              <div className="um-sort">
                <EmptyState size="sm" title={text.empty.title} text={text.empty.text} />
              </div>
            ) : (
              <SortableList
                ids={items}
                onReorder={(next) => setNotchModules(tools ? ['actions', ...next] : next)}
                labelFor={(id) => itemRow(id).label}
                flashId={flashId}
                itemAttrs={(id, i) => ({
                  'data-more': i >= from ? '' : undefined,
                  'data-setting': `notch-module-${id}`,
                })}
                renderItem={(id, { handle }) =>
                  renderRow(id, handle, true, items.indexOf(id) >= from)
                }
              />
            )}
            {hidden.length > 0 && (
              <div className="um-sort">
                <div className="um-notch-hidden">{text.offGroup}</div>
                {hidden.map((id) => (
                  <div key={id} className="um-sort__item" data-off="" data-setting={`notch-module-${id}`}>
                    {renderRow(id, null, false, false)}
                  </div>
                ))}
              </div>
            )}
          </SettingsSection>

          {hiddenHosts.length > 0 && (
            <SettingsSection
              anchor="notch-hidden-on"
              title={hiddenOn.label}
              action={(
                <Button variant="ghost" size="sm" onClick={clearHiddenHosts}>
                  {hiddenOn.action}
                </Button>
              )}
            >
              <p className="settings-intro">{text.hiddenOn}</p>
              <div className="um-notch-chips">
                {hiddenHosts.map((host) => (
                  <span key={host} className="um-notch-chip">
                    {host}
                    <Button variant="bare"
                      type="button"
                      className="um-notch-chip__remove"
                      aria-label={hiddenOn.chipAria(host)}
                      onClick={() => removeHiddenHost(host)}
                    >
                      <XLg size={9} aria-hidden="true" />
                    </Button>
                  </span>
                ))}
              </div>
            </SettingsSection>
          )}

          <div className="settings-rows">
            <SettingsRow {...rowProps(rows, 'notch-reset')}>
              <Button variant="secondary" size="sm" aria-label={reset.label} onClick={resetLayout}>
                {reset.action}
              </Button>
            </SettingsRow>
          </div>
        </>
      )}
    </div>
  );
};

export default Notch;
