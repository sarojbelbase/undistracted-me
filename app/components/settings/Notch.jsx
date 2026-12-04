/**
 * Notch settings (5.3.0): the strip.
 *
 * A live preview (the real notch renderer inside a fake page) sits at the top,
 * followed by the enable and behaviour rows, the drag-to-reorder module list
 * with per-module options, the hidden-host chips and a reset button.
 *
 * The content script and this tab both read module metadata from
 * `app/content/notchModel.js` (single source of truth) and this tab drives the
 * renderer through `createNotchView` from `app/content/notchView.js`.
 *
 * @since 5.2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import {
  AlarmFill,
  BellFill,
  BookmarkFill,
  Calendar2DateFill,
  CalendarEventFill,
  CheckCircleFill,
  ChevronDown,
  CloudSunFill,
  Grid3x3GapFill,
  HourglassSplit,
  LightningChargeFill,
  PlayCircleFill,
  StopwatchFill,
  XLg,
} from '../../icons';
import { useSettingsStore } from '../../store';
import { useNotchHiddenHosts } from '../../hooks/useNotchHiddenHosts';
import {
  DEFAULT_BEHAVIOR,
  DEFAULT_MODULES,
  MODULE_REGISTRY,
  optionValue,
} from '../../content/notchModel';
import { MODULE_IDS, MODULE_OPTIONS, moreFrom } from '../../content/notchOptions';
import { createNotchView } from '../../content/notchView';
import { SettingsRow } from '../ui/SettingsRow';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Toggle } from '../ui/Toggle';
import { Button } from '../ui/Button';
import { IconTile } from '../ui/IconTile';
import { EmptyState } from '../ui/EmptyState';
import { SortableList } from '../ui/SortableList';
import { EdgePicker } from '../ui/EdgePicker';
import { SectionLabel } from './profileVisuals';

const MIN = 60 * 1000;

// Module id -> dooicons glyph. Matches the icon names in the notch model.
const MODULE_ICONS = {
  pomodoro: AlarmFill,
  events: CalendarEventFill,
  tasks: CheckCircleFill,
  alerts: BellFill,
  media: PlayCircleFill,
  budget: StopwatchFill,
  actions: LightningChargeFill,
  topSites: Grid3x3GapFill,
  date: Calendar2DateFill,
  weather: CloudSunFill,
  bookmarks: BookmarkFill,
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

const SCENARIO_OPTIONS = [
  { label: 'Idle', value: 'idle' },
  { label: 'Focus', value: 'focus' },
  { label: 'Event soon', value: 'event' },
];

const PREVIEW_HOST = 'example.com';

const PREVIEW_TOP_SITES = [
  { host: 'github.com', title: 'GitHub', url: 'https://github.com' },
  { host: 'claude.ai', title: 'Claude', url: 'https://claude.ai' },
  { host: 'youtube.com', title: 'YouTube', url: 'https://youtube.com' },
  { host: 'news.ycombinator.com', title: 'Hacker News', url: 'https://news.ycombinator.com' },
  { host: 'cloudflare.com', title: 'Cloudflare', url: 'https://cloudflare.com' },
];

/**
 * Demo snapshot for the live preview. `now` is fixed so the edge light progress
 * is static (enough to read while customizing). The scenario decides the live
 * thing: Idle has none, Focus runs a pomodoro about a quarter through, Event
 * soon shows an event starting in nine minutes.
 */
function buildPreviewSnapshot(scenario, now) {
  const T = (min) => now + min * MIN;
  return {
    meta: { name: 'Study', accent: '#7bc8a4', isDefault: false },
    pomodoro:
      scenario === 'focus'
        ? { endTime: T(19), duration: 25 * 60, sessionType: 'focus' }
        : null,
    tasks: {
      pending: 5,
      dueSoon: 1,
      overdue: 0,
      top: [
        { id: 't1', title: 'Ship the notch plan', due: new Date(now).toISOString() },
        { id: 't2', title: 'Review pull request', due: new Date(now + 3 * 24 * 60 * MIN).toISOString() },
        { id: 't3', title: 'Renew domain', due: null },
      ],
    },
    events:
      scenario === 'event'
        ? [
            { id: 'e1', title: 'Design review', startMs: T(9), endMs: T(39) },
            { id: 'e2', title: 'Team sync', startMs: T(190), endMs: T(220) },
          ]
        : [{ id: 'e2', title: 'Team sync', startMs: T(190), endMs: T(220) }],
    feed: [],
    feedSeenAt: 0,
    media: null,
    budget: null,
    countdown: null,
    date: { ne: 'Mangsir 19, 2083', en: 'Fri, Dec 4' },
    weather: { temperature: 12.4, description: 'Mainly clear' },
    topSites: PREVIEW_TOP_SITES,
    bookmarks: [],
  };
}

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
  const {
    hosts: hiddenHosts,
    clear: clearHiddenHosts,
    remove: removeHiddenHost,
  } = useNotchHiddenHosts();

  const [scenario, setScenario] = useState('idle');
  const [openId, setOpenId] = useState(null);
  const [flashId, setFlashId] = useState(null);
  const [now] = useState(() => Date.now());

  const previewRef = useRef(null);
  const viewRef = useRef(null);
  const flashTimer = useRef(null);

  const active = notchModules.filter((id) => MODULE_REGISTRY[id]);
  const hidden = MODULE_IDS.filter((id) => !active.includes(id));

  // Index where "More" starts on a typical screen: persistent modules assumed
  // present, transient ones absent.
  const from = useMemo(
    () => moreFrom(active, notchOptions, notchBehavior.density),
    [active, notchOptions, notchBehavior.density],
  );

  // Mount the real renderer into the preview frame, pinned open so the strip
  // layout is visible while customizing.
  useEffect(() => {
    if (!notchEnabled) return undefined;
    const el = previewRef.current;
    if (!el) return undefined;
    const view = createNotchView({
      root: el,
      mode: 'preview',
      now,
      snapshot: buildPreviewSnapshot(scenario, now),
      settings: {
        position: notchPosition,
        modules: notchModules,
        options: notchOptions,
        behavior: notchBehavior,
        forceView: 'open',
      },
      host: PREVIEW_HOST,
      onAction: () => {},
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Mount and unmount are gated on the master toggle only; changes below are
    // patched in place by the next effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notchEnabled]);

  // Patch the preview in place whenever anything the user controls changes.
  useEffect(() => {
    if (!notchEnabled || !viewRef.current) return;
    viewRef.current.update({
      now,
      snapshot: buildPreviewSnapshot(scenario, now),
      settings: {
        position: notchPosition,
        modules: notchModules,
        options: notchOptions,
        behavior: notchBehavior,
        forceView: 'open',
      },
      host: PREVIEW_HOST,
    });
  }, [notchEnabled, notchModules, notchOptions, notchBehavior, notchPosition, scenario, now]);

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

  // Reset module order, per-module options and behaviour to their defaults. The
  // store only exposes a per-module option setter, so each module's options are
  // set back to their defaults (the same values `optionValue` returns when the
  // options map is empty). Position is left alone.
  const resetLayout = () => {
    setNotchModules([...DEFAULT_MODULES]);
    setNotchBehavior({ ...DEFAULT_BEHAVIOR });
    for (const id of MODULE_IDS) {
      const specs = MODULE_OPTIONS[id];
      if (!specs?.length) continue;
      const patch = {};
      for (const spec of specs) patch[spec.key] = spec.def;
      setNotchOptions(id, patch);
    }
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
            <button
              type="button"
              className="um-sort__ib"
              aria-expanded={expanded}
              aria-label={`${meta.label} options`}
              onClick={() => setOpenId(expanded ? null : id)}
            >
              <ChevronDown size={11} aria-hidden="true" />
            </button>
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

  const preview = (
    <div className="um-notch-preview">
      <div className="um-notch-preview__frame">
        <div className="um-notch-preview__skeleton" aria-hidden="true">
          <div className="um-notch-preview__line um-notch-preview__line--title" style={{ width: '62%' }} />
          <div className="um-notch-preview__line" style={{ width: '92%' }} />
          <div className="um-notch-preview__line" style={{ width: '84%' }} />
          <div className="um-notch-preview__line" style={{ width: '56%' }} />
          <div className="um-notch-preview__line" style={{ width: '78%' }} />
        </div>
        <div ref={previewRef} className="um-notch-preview__mount" />
      </div>
      <div className="um-notch-preview__scenario">
        <SegmentedControl
          inline
          size="sm"
          ariaLabel="Preview scenario"
          options={SCENARIO_OPTIONS}
          value={scenario}
          onChange={setScenario}
        />
      </div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {preview}

      <SettingsRow
        label="Notch"
        description="A slim strip on every website. It shows what is live and opens into your quick tools."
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

          <SettingsRow label="Live alerts" description="Peek shows a note for a few seconds. Dot only never opens by itself.">
            <SegmentedControl
              inline
              size="sm"
              ariaLabel="Live alerts"
              options={ALERTS_OPTIONS}
              value={notchBehavior.alerts}
              onChange={(alerts) => setNotchBehavior({ alerts })}
            />
          </SettingsRow>

          <SettingsRow label="Live activity in the tab" description="Timer or next event shown while the strip is closed">
            <Toggle
              checked={notchBehavior.liveInTab}
              onChange={(liveInTab) => setNotchBehavior({ liveInTab })}
              ariaLabel="Live activity in the tab"
            />
          </SettingsRow>

          <SettingsRow label="Edge light" description="A thin light along the edge for timers, soon events and overdue tasks">
            <Toggle
              checked={notchBehavior.edgeLight}
              onChange={(edgeLight) => setNotchBehavior({ edgeLight })}
              ariaLabel="Edge light"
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

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
            <SectionLabel>Modules</SectionLabel>
            <p style={{ margin: 0, fontSize: 11, lineHeight: 1.5, color: 'var(--w-ink-4)' }}>
              {hint}
            </p>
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
          </div>

          {hiddenHosts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
              <SectionLabel>Hidden on</SectionLabel>
              <div className="um-notch-chips">
                {hiddenHosts.map((host) => (
                  <span key={host} className="um-notch-chip">
                    {host}
                    <button
                      type="button"
                      className="um-notch-chip__remove"
                      aria-label={`Show on ${host}`}
                      onClick={() => removeHiddenHost(host)}
                    >
                      <XLg size={9} aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
              <div>
                <Button variant="secondary" size="sm" onClick={clearHiddenHosts}>
                  {`Show on all sites (${hiddenHosts.length})`}
                </Button>
              </div>
            </div>
          )}

          <div style={{ marginTop: 20 }}>
            <Button variant="secondary" size="sm" onClick={resetLayout}>
              Reset layout
            </Button>
          </div>
        </>
      )}
    </div>
  );
};

export default Notch;
