/**
 * Profile Studio: the full per-profile editor (P3-01, PROF-3 / 4.11.0), now a
 * two-pane expanded dialog (rail + main) matching the Settings dialog visual.
 *
 * The rail navigates the profile's sections (Identity, Widgets, Routines,
 * Focus, Look Away, Schedule, More); the main pane shows the active section's
 * body. Edits happen on a local draft; nothing is written to the store until
 * Save, and Cancel discards the draft for free. The base settings are never
 * touched.
 *
 * @since 4.11.0
 * @since 4.12.0 expanded dialog (rail + main) and Routines section.
 */

import { useState } from 'react';
import {
  CheckLg,
  XLg,
  Person,
  ShieldLockFill,
  Grid,
  LightningCharge,
  Bullseye,
  Eye,
  Clock,
  Gear,
} from 'react-bootstrap-icons';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Toggle } from '../ui/Toggle';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { TooltipBtn } from '../ui/TooltipBtn';
import { TintedChip } from '../ui/TintedChip';
import { ProfileIcon, SectionLabel, colorHex } from '../settings/profileVisuals';
import { RoutinesSection } from './RoutinesSection';
import { ACCENT_COLORS } from '../../theme';
import { PROFILE_ICONS, FOCUS_PANEL_KEYS, FOCUS_TOP_KEYS } from '../../profiles/schema';
import { isInstanceVisibleIn, setInstanceShown } from '../../profiles/widgetVisibility';
import { triStateFromBoolean, booleanFromTriState, toggleScheduleDay } from '../../profiles/profileStudioUtils';
import { WIDGET_REGISTRY } from '../../widgets/index';
import { useProfilesStore } from '../../profiles/useProfilesStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useWidgetInstancesStore } from '../../store/useWidgetInstancesStore';
import { useAutoTheme } from '../../hooks/useAutoTheme';
import { extractDomain } from '../../utilities/siteBlocker';

/** Recursively copy plain objects and arrays; primitives pass through. */
function deepCopy(value) {
  if (Array.isArray(value)) return value.map(deepCopy);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) out[key] = deepCopy(value[key]);
    return out;
  }
  return value;
}

/**
 * Build an editable draft from a profile: deep-copies the editable fields so
 * the store's `ProfileDef` is never mutated while the user edits. Identity
 * fields (`id`, `order`, `isDefault`, `updatedAt`) are deliberately omitted;
 * Save reads them from the store via `updateProfile(profile.id, draft)`.
 *
 * @param {import('../../profiles/schema').ProfileDef} profile Profile being edited.
 * @returns {Object} A fresh, independent draft of the editable fields.
 */
export function draftFromProfile(profile) {
  return deepCopy({
    name: profile.name,
    color: profile.color,
    icon: profile.icon,
    tintCanvas: profile.tintCanvas,
    blocking: profile.blocking,
    focus: profile.focus,
    lookAway: profile.lookAway,
    quiet: profile.quiet,
    schedule: profile.schedule,
    strict: profile.strict,
    allowAiSwitch: profile.allowAiSwitch,
    widgets: profile.widgets,
    routines: profile.routines ?? [],
  });
}

/** A label + `Toggle` settings row, matching Appearance's toggle rows. */
const ToggleRow = ({ label, checked, onChange, ariaLabel }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      padding: '10px 12px',
      borderRadius: 11,
      background: 'var(--panel-bg)',
      border: '1px solid var(--card-border)',
    }}
  >
    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--w-ink-2)' }}>{label}</span>
    <Toggle checked={checked} onChange={onChange} ariaLabel={ariaLabel} />
  </div>
);

const TRI_STATE_OPTIONS = [
  { label: 'Inherit', value: 'inherit' },
  { label: 'On', value: 'on' },
  { label: 'Off', value: 'off' },
];

/** A label + `SegmentedControl` tri-state row (inherit / on / off). */
const TriStateRow = ({ label, value, onChange }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      padding: '10px 12px',
      borderRadius: 11,
      background: 'var(--panel-bg)',
      border: '1px solid var(--card-border)',
    }}
  >
    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--w-ink-2)' }}>{label}</span>
    <SegmentedControl
      size="sm"
      inline
      ariaLabel={label}
      options={TRI_STATE_OPTIONS}
      value={triStateFromBoolean(value)}
      onChange={(v) => onChange(booleanFromTriState(v))}
    />
  </div>
);

const BLOCKING_MODE_OPTIONS = [
  { label: 'While active', value: 'while-active' },
  { label: 'Until schedule ends', value: 'until-schedule-ends' },
];

const LOOK_AWAY_MODE_OPTIONS = [
  { label: 'Inherit', value: 'inherit' },
  { label: 'On', value: 'on' },
  { label: 'Off', value: 'off' },
];

/** Human-friendly labels for the focus left-zone panels, in display order. */
const FOCUS_PANEL_LABELS = {
  pomodoro: 'Pomodoro',
  event: 'Calendar events',
  occasion: 'Occasions',
  stock: 'Stocks',
  spotify: 'Spotify',
};

/** Human-friendly labels for the focus flat toggles. */
const FOCUS_BOOL_LABELS = {
  searchBar: 'Search bar',
  tasks: 'Tasks',
  greeting: 'Greeting',
  worldClocks: 'World clocks',
};

/** Human-friendly labels for the focus top-bar info items, in display order. */
const FOCUS_TOP_LABELS = {
  weatherIcon: 'Weather icon',
  weatherTemp: 'Temperature',
  date: 'Date',
  year: 'Year',
  screenTime: 'Screen time',
};

/** Weekday labels, Sunday first (days 0-6, 0 = Sunday). */
const SCHEDULE_DAY_LABELS = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

/** type -> display title, from the widget registry. */
const WIDGET_TITLE_BY_TYPE = Object.fromEntries(
  WIDGET_REGISTRY.map((w) => [w.type, w.title]),
);

/** Rail sections, in display order. */
const SECTIONS = [
  { id: 'identity', label: 'Identity', icon: Person },
  { id: 'blocking', label: 'Blocking', icon: ShieldLockFill },
  { id: 'widgets', label: 'Widgets', icon: Grid },
  { id: 'routines', label: 'Routines', icon: LightningCharge },
  { id: 'focus', label: 'Focus', icon: Bullseye },
  { id: 'lookAway', label: 'Look Away', icon: Eye },
  { id: 'schedule', label: 'Schedule', icon: Clock },
  { id: 'more', label: 'More', icon: Gear },
];

export function ProfileStudio({ profile, onClose }) {
  const updateProfile = useProfilesStore((s) => s.updateProfile);

  const mode = useSettingsStore((s) => s.mode);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });
  const isDark = effectiveMode === 'dark';

  const [draft, setDraft] = useState(() => draftFromProfile(profile));
  const [section, setSection] = useState('identity');
  const [domainInput, setDomainInput] = useState('');

  // Widget instances: read the current id list straight from the store (never a
  // render closure) so `setInstanceShown` can materialize `'all'` correctly.
  const instances = useWidgetInstancesStore((s) => s.instances);
  const allInstanceIds = instances.map((i) => i.id);

  // TODO(prof-3): live preview through resolveEffective(baseSettings, draft).
  // Editing the active profile should re-render the canvas behind this modal;
  // deferred until the follow-up task wires the resolver into the Studio.

  const save = () => {
    if (!draft.name.trim()) return;
    updateProfile(profile.id, draft);
    onClose();
  };

  const addDomain = () => {
    const domain = extractDomain(domainInput);
    if (!domain) return;
    setDomainInput('');
    setDraft((prev) => {
      if (prev.blocking.sites.includes(domain)) return prev;
      return {
        ...prev,
        blocking: { ...prev.blocking, sites: [...prev.blocking.sites, domain] },
      };
    });
  };

  const removeDomain = (domain) => {
    setDraft((prev) => ({
      ...prev,
      blocking: {
        ...prev.blocking,
        sites: prev.blocking.sites.filter((s) => s !== domain),
      },
    }));
  };

  // ── Widgets ──
  const setWidgetShown = (instanceId, shown) => {
    setDraft((prev) => ({
      ...prev,
      widgets: setInstanceShown(prev.widgets, instanceId, allInstanceIds, shown),
    }));
  };

  // ── Focus (tri-state leaves; `undefined` = inherit from base) ──
  const setPanel = (key, value) =>
    setDraft((prev) => ({
      ...prev,
      focus: { ...prev.focus, panels: { ...prev.focus.panels, [key]: value } },
    }));

  const setTop = (key, value) =>
    setDraft((prev) => ({
      ...prev,
      focus: { ...prev.focus, top: { ...prev.focus.top, [key]: value } },
    }));

  const setFocusLeaf = (key, value) =>
    setDraft((prev) => ({
      ...prev,
      focus: { ...prev.focus, [key]: value },
    }));

  // focus.bg is { inherit: true } | { inherit: false }. No picker UI yet.
  const setBgOverride = (next) =>
    setDraft((prev) => ({
      ...prev,
      focus: { ...prev.focus, bg: { inherit: !next } },
    }));

  // ── LookAway ──
  const setLookAwayMode = (mode) =>
    setDraft((prev) => ({
      ...prev,
      lookAway: { ...prev.lookAway, mode },
    }));

  const setLookAwayInterval = (interval) =>
    setDraft((prev) => ({
      ...prev,
      lookAway: { ...prev.lookAway, interval },
    }));

  // ── Schedule ──
  const setScheduleEnabled = (enabled) =>
    setDraft((prev) => ({ ...prev, schedule: { ...prev.schedule, enabled } }));

  const toggleDay = (day) =>
    setDraft((prev) => ({
      ...prev,
      schedule: { ...prev.schedule, days: toggleScheduleDay(prev.schedule.days, day) },
    }));

  const setScheduleTime = (key, value) =>
    setDraft((prev) => ({
      ...prev,
      schedule: { ...prev.schedule, [key]: value === '' ? null : value },
    }));

  return (
    <Modal
      onClose={onClose}
      ariaLabel={`Edit profile: ${profile.name}`}
      className="pocket-modal-shell"
    >
      <div className="pocket-modal">
        {/* ── Header ── */}
        <div className="pocket-modal__head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                flexShrink: 0,
                background: 'color-mix(in srgb, var(--w-accent) 12%, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ProfileIcon name={profile.icon} size={18} color="var(--w-accent)" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--w-ink-1)', lineHeight: '1.2' }}>
                {profile.name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--w-ink-4)', marginTop: 2 }}>
                Edit profile
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile studio"
            style={{
              flexShrink: 0,
              width: 26,
              height: 26,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'var(--panel-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: '50%',
              cursor: 'pointer',
              color: 'var(--w-ink-3)',
              transition: 'background 0.15s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--card-bg)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'var(--panel-bg)';
            }}
          >
            <XLg size={10} />
          </button>
        </div>

        {/* ── Rail + content ── */}
        <div className="settings-expanded">
          <nav className="settings-rail" role="tablist" aria-label="Profile sections">
            {SECTIONS.map((s) => {
              const Icon = s.icon;
              const isActive = s.id === section;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`settings-rail__item${isActive ? ' settings-rail__item--active' : ''}`}
                  onClick={() => setSection(s.id)}
                >
                  <span className="settings-rail__icon">
                    <Icon size={14} />
                  </span>
                  <span>{s.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pocket-main">
            <div className="settings-scroll" role="tabpanel" aria-label={SECTIONS.find((s) => s.id === section)?.label}>
              <div className="settings-panel">
                {/* ── Identity ── */}
                {section === 'identity' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <SectionLabel>Identity</SectionLabel>
                    <Input
                      pill
                      value={draft.name}
                      placeholder="Profile name"
                      aria-label="Profile name"
                      onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                    />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {ACCENT_COLORS.map((c) => {
                        const selected = draft.color === c.name;
                        return (
                          <TooltipBtn
                            key={c.name}
                            tooltip={c.name}
                            onClick={() => setDraft((prev) => ({ ...prev, color: c.name }))}
                            style={{
                              width: 27,
                              height: 27,
                              borderRadius: '50%',
                              border: 'none',
                              padding: 0,
                              backgroundColor: colorHex(c.name, isDark),
                              boxShadow: selected ? 'inset 0 0 0 99px rgba(0,0,0,0.22)' : 'none',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              transition: 'all 0.15s ease',
                              flexShrink: 0,
                            }}
                          >
                            {selected && (
                              <CheckLg size={12} style={{ color: isDark ? (c.darkFg ?? c.fg) : c.fg }} />
                            )}
                          </TooltipBtn>
                        );
                      })}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {PROFILE_ICONS.map((icon) => {
                        const selected = draft.icon === icon;
                        return (
                          <TooltipBtn
                            key={icon}
                            tooltip={icon}
                            onClick={() => setDraft((prev) => ({ ...prev, icon }))}
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: 10,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              flexShrink: 0,
                              border: selected ? '1.5px solid var(--w-accent)' : '1px solid var(--w-divider)',
                              background: selected
                                ? 'color-mix(in srgb, var(--w-accent) 12%, transparent)'
                                : 'transparent',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <ProfileIcon
                              name={icon}
                              size={16}
                              color={selected ? 'var(--w-accent)' : 'var(--w-ink-3)'}
                            />
                          </TooltipBtn>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* ── Blocking ── */}
                {section === 'blocking' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <SectionLabel>Blocking</SectionLabel>
                    {draft.blocking.sites.length > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          borderRadius: 12,
                          border: '1px solid var(--card-border)',
                          overflow: 'hidden',
                        }}
                      >
                        {draft.blocking.sites.map((site, i) => {
                          const isLast = i === draft.blocking.sites.length - 1;
                          return (
                            <div
                              key={site}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                padding: '9px 12px',
                                background: 'var(--panel-bg)',
                                borderBottom: isLast ? 'none' : '1.5px solid var(--w-divider)',
                              }}
                            >
                              <span
                                style={{
                                  flex: 1,
                                  minWidth: 0,
                                  fontSize: 12.5,
                                  fontWeight: 600,
                                  color: 'var(--w-ink-2)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {site}
                              </span>
                              <IconButton label={`Remove ${site}`} size="sm" onClick={() => removeDomain(site)}>
                                <XLg size={11} />
                              </IconButton>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <div style={{ flex: 1 }}>
                        <Input
                          pill
                          value={domainInput}
                          onChange={(e) => setDomainInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) addDomain();
                          }}
                          placeholder="Add a domain, e.g. reddit.com"
                          aria-label="Add a domain"
                        />
                      </div>
                      <Button variant="secondary" onClick={addDomain} disabled={!domainInput.trim()}>
                        Add
                      </Button>
                    </div>
                    <SegmentedControl
                      ariaLabel="Blocking mode"
                      options={BLOCKING_MODE_OPTIONS}
                      value={draft.blocking.mode}
                      onChange={(mode) =>
                        setDraft((prev) => ({ ...prev, blocking: { ...prev.blocking, mode } }))
                      }
                    />
                  </section>
                )}

                {/* ── Widgets ── */}
                {section === 'widgets' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <SectionLabel>Widgets</SectionLabel>
                    {instances.length === 0 ? (
                      <span style={{ fontSize: 12, color: 'var(--w-ink-4)', padding: '2px 12px' }}>
                        No widgets added yet.
                      </span>
                    ) : (
                      instances.map((instance) => {
                        const title = WIDGET_TITLE_BY_TYPE[instance.type] ?? instance.type;
                        return (
                          <ToggleRow
                            key={instance.id}
                            label={title}
                            checked={isInstanceVisibleIn(instance.id, draft.widgets)}
                            onChange={(next) => setWidgetShown(instance.id, next)}
                            ariaLabel={title}
                          />
                        );
                      })
                    )}
                  </section>
                )}

                {/* ── Routines ── */}
                {section === 'routines' && (
                  <RoutinesSection
                    routines={draft.routines}
                    onChange={(routines) => setDraft((prev) => ({ ...prev, routines }))}
                    isDark={isDark}
                  />
                )}

                {/* ── Focus ── */}
                {section === 'focus' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <SectionLabel>Focus</SectionLabel>
                    {FOCUS_PANEL_KEYS.map((key) => (
                      <TriStateRow
                        key={key}
                        label={FOCUS_PANEL_LABELS[key]}
                        value={draft.focus.panels[key]}
                        onChange={(v) => setPanel(key, v)}
                      />
                    ))}
                    {Object.keys(FOCUS_BOOL_LABELS).map((key) => (
                      <TriStateRow
                        key={key}
                        label={FOCUS_BOOL_LABELS[key]}
                        value={draft.focus[key]}
                        onChange={(v) => setFocusLeaf(key, v)}
                      />
                    ))}
                    {FOCUS_TOP_KEYS.map((key) => (
                      <TriStateRow
                        key={key}
                        label={FOCUS_TOP_LABELS[key]}
                        value={draft.focus.top[key]}
                        onChange={(v) => setTop(key, v)}
                      />
                    ))}
                    {/* TODO(prof-3): background picker UI is deferred; focus.bg override is inherit-only for now. */}
                    <ToggleRow
                      label="Override background"
                      checked={draft.focus.bg.inherit === false}
                      onChange={(next) => setBgOverride(next)}
                      ariaLabel="Override background"
                    />
                  </section>
                )}

                {/* ── Look Away ── */}
                {section === 'lookAway' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <SectionLabel>Look Away</SectionLabel>
                    <SegmentedControl
                      ariaLabel="Look away mode"
                      options={LOOK_AWAY_MODE_OPTIONS}
                      value={draft.lookAway.mode}
                      onChange={setLookAwayMode}
                    />
                    {draft.lookAway.mode === 'on' && (
                      <Input
                        pill
                        type="number"
                        min={1}
                        value={draft.lookAway.interval ?? ''}
                        placeholder="Minutes"
                        aria-label="Look away interval (minutes)"
                        suffix={
                          <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--w-ink-4)' }}>min</span>
                        }
                        onChange={(e) => {
                          const raw = e.target.value;
                          const num = raw === '' ? undefined : Number(raw);
                          setLookAwayInterval(
                            num && Number.isFinite(num) && num > 0 ? num : undefined,
                          );
                        }}
                      />
                    )}
                  </section>
                )}

                {/* ── Schedule ── */}
                {section === 'schedule' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <SectionLabel>Schedule</SectionLabel>
                    <ToggleRow
                      label="Enabled"
                      checked={draft.schedule.enabled}
                      onChange={setScheduleEnabled}
                      ariaLabel="Enable schedule"
                    />
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                        opacity: draft.schedule.enabled ? 1 : 0.5,
                      }}
                    >
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {SCHEDULE_DAY_LABELS.map(({ value, label }) => {
                          const active = draft.schedule.days.includes(value);
                          return (
                            <TintedChip
                              key={value}
                              size="sm"
                              onClick={() => toggleDay(value)}
                              aria-pressed={active}
                              disabled={!draft.schedule.enabled}
                              style={
                                active
                                  ? undefined
                                  : {
                                      background: 'color-mix(in srgb, var(--w-ink-6) 55%, transparent)',
                                      color: 'var(--w-ink-3)',
                                    }
                              }
                            >
                              {label}
                            </TintedChip>
                          );
                        })}
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        {[
                          { key: 'start', label: 'Start' },
                          { key: 'end', label: 'End' },
                        ].map(({ key, label }) => (
                          <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--w-ink-3)' }}>
                              {label}
                            </span>
                            <input
                              type="time"
                              value={draft.schedule[key] ?? ''}
                              disabled={!draft.schedule.enabled}
                              aria-label={`Schedule ${label.toLowerCase()} time`}
                              onChange={(e) => setScheduleTime(key, e.target.value)}
                              style={{
                                height: 36,
                                padding: '0 10px',
                                borderRadius: 11,
                                background: 'var(--panel-bg)',
                                border: '1px solid var(--card-border)',
                                color: 'var(--w-ink-2)',
                                fontSize: 13,
                                fontWeight: 600,
                                fontFamily: 'inherit',
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                )}

                {/* ── More ── */}
                {section === 'more' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <SectionLabel>More</SectionLabel>
                    <ToggleRow
                      label="Tint canvas"
                      checked={draft.tintCanvas}
                      onChange={(next) => setDraft((prev) => ({ ...prev, tintCanvas: next }))}
                      ariaLabel="Tint canvas"
                    />
                    <ToggleRow
                      label="Strict mode"
                      checked={draft.strict.enabled}
                      onChange={(next) => setDraft((prev) => ({ ...prev, strict: { enabled: next } }))}
                      ariaLabel="Strict mode"
                    />
                    <ToggleRow
                      label="Allow AI switch"
                      checked={draft.allowAiSwitch}
                      onChange={(next) => setDraft((prev) => ({ ...prev, allowAiSwitch: next }))}
                      ariaLabel="Allow AI switch"
                    />
                  </section>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── Footer ── */}
        <div
          style={{
            flexShrink: 0,
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            padding: '12px 20px 16px',
            borderTop: '1.5px solid var(--w-divider)',
            background: 'var(--card-bg)',
          }}
        >
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={!draft.name.trim()}>
            Save
          </Button>
        </div>
      </div>
    </Modal>
  );
}
