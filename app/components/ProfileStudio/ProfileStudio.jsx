/**
 * Profile Studio: the full per-profile editor (P3-01, PROF-3 / 4.11.0), now a
 * two-pane expanded dialog (rail + main) matching the Settings dialog visual.
 *
 * The rail navigates the profile's sections (SECTIONS); the main pane shows the
 * active section's body. Edits happen on a local draft; nothing is written to
 * the store until Save, and Cancel discards the draft for free. The base
 * settings are never touched.
 *
 * @since 4.11.0
 * @since 4.12.0 expanded dialog (rail + main) and Routines section.
 */

import { SettingsField, SettingsHeading } from '../ui/SettingsSection';
import { useState } from 'react';
import {
  CheckLg,
  XLg,
  PersonFill,
  ShieldLockFill,
  GridFill,
  EyeFill,
  ClockFill,
  GearFill,
} from '../../icons';
import { DiscardQuestion, useDiscardGuard } from '../ui/DiscardGuard';
import { Modal } from '../ui/Modal';
import { RailTabs } from '../ui/RailTabs';
import { Input } from '../ui/Input';
import { Toggle } from '../ui/Toggle';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { TooltipBtn } from '../ui/TooltipBtn';
import { DayPicker } from '../ui/DayPicker';
import { SegmentedDateTime } from '../ui/SegmentedDateTime';
import { SettingsRow } from '../ui/SettingsRow';
import { ProfileTile } from '../ui/ProfileTile';
import { ProfileIcon, colorHex } from '../settings/profileVisuals';
import { BullseyeFillIcon } from '../../assets/svg/BullseyeFillIcon';
import { ACCENT_COLORS } from '../../theme';
import { PROFILE_ICONS, FOCUS_PANEL_KEYS, FOCUS_TOP_KEYS } from '../../profiles/schema';
import { isInstanceVisibleIn, setInstanceShown } from '../../profiles/widgetVisibility';
import { triStateFromBoolean, booleanFromTriState } from '../../profiles/profileStudioUtils';
import { WIDGET_REGISTRY } from '../../widgets/index';
import { useProfilesStore } from '../../profiles/useProfilesStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useWidgetInstancesStore } from '../../store/useWidgetInstancesStore';
import { useAutoTheme } from '../../hooks/useAutoTheme';
import { extractDomain } from '../../utilities/siteBlocker';
import { BUTTONS } from '../../constants/copy';
import { profiles as words } from '../settings/copy/profiles';
import { hintOf } from '../settings/copy/read';
import { refreshActiveProfile } from '../../profiles/applier';

const { text } = words;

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

/** A settings row with a switch, named by its label. */
const ToggleRow = ({ label, hint, checked, onChange, disabled }) => (
  <SettingsRow label={label} description={hint}>
    <Toggle checked={checked} onChange={onChange} ariaLabel={label} disabled={disabled} />
  </SettingsRow>
);

/** A settings row set here (On, Off) or left to the main settings (Default). */
const TriStateRow = ({ label, value, onChange }) => (
  <SettingsRow label={label}>
    <SegmentedControl
      size="sm"
      inline
      ariaLabel={label}
      options={text.triState}
      value={triStateFromBoolean(value)}
      onChange={(v) => onChange(booleanFromTriState(v))}
    />
  </SettingsRow>
);

/** type -> display title, from the widget registry. */
const WIDGET_TITLE_BY_TYPE = Object.fromEntries(
  WIDGET_REGISTRY.map((w) => [w.type, w.title]),
);

/** Rail sections, in display order. */
const SECTIONS = [
  { id: 'identity', icon: PersonFill },
  { id: 'blocking', icon: ShieldLockFill },
  { id: 'widgets', icon: GridFill },
  { id: 'focus', icon: BullseyeFillIcon },
  { id: 'lookAway', icon: EyeFill },
  { id: 'schedule', icon: ClockFill },
  { id: 'more', icon: GearFill },
];

export function ProfileStudio({ profile, onClose }) {
  const updateProfile = useProfilesStore((s) => s.updateProfile);
  const locked = useProfilesStore((s) => s.activeId === profile.id) && !!profile.strict?.enabled;

  const mode = useSettingsStore((s) => s.mode);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });
  const isDark = effectiveMode === 'dark';

  const [start] = useState(() => draftFromProfile(profile));
  const [draft, setDraft] = useState(start);
  const [section, setSection] = useState('identity');
  const [domainInput, setDomainInput] = useState('');

  // A site typed but not added yet is kept: Save would otherwise drop it.
  const withTypedSite = (d) => {
    const domain = extractDomain(domainInput);
    if (!domain || d.blocking.sites.includes(domain)) return d;
    return { ...d, blocking: { ...d.blocking, sites: [...d.blocking.sites, domain] } };
  };
  const guard = useDiscardGuard(JSON.stringify(withTypedSite(draft)) !== JSON.stringify(start), onClose);

  // Widget instances: read the current id list straight from the store (never a
  // render closure) so `setInstanceShown` can materialize `'all'` correctly.
  const instances = useWidgetInstancesStore((s) => s.instances);
  const allInstanceIds = instances.map((i) => i.id);

  // TODO(prof-3): live preview through resolveEffective(baseSettings, draft).
  // Editing the active profile should re-render the canvas behind this modal;
  // deferred until the follow-up task wires the resolver into the Studio.

  const save = () => {
    if (!draft.name.trim()) return;
    updateProfile(profile.id, withTypedSite(draft));
    refreshActiveProfile(profile);
    onClose();
  };

  const addDomain = () => {
    if (!extractDomain(domainInput)) return;
    setDraft(withTypedSite);
    setDomainInput('');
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

  const setScheduleDays = (days) =>
    setDraft((prev) => ({ ...prev, schedule: { ...prev.schedule, days } }));

  const setScheduleTime = (key, value) =>
    setDraft((prev) => ({
      ...prev,
      schedule: { ...prev.schedule, [key]: value === '' ? null : value },
    }));

  const { editor, blocking, focus, lookAway, schedule, more } = text;
  const names = editor.sections;

  return (
    <Modal
      onClose={guard.close}
      ariaLabel={editor.aria(profile.name)}
      className="pocket-modal-shell"
    >
      <div className="pocket-modal">
        {/* ── Header ── */}
        <div className="pocket-modal__head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <ProfileTile icon={profile.icon} hex={colorHex(profile.color, isDark)} size="lg" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--w-ink-1)', lineHeight: '1.2' }}>
                {profile.name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--w-ink-4)', marginTop: 2 }}>
                {editor.title}
              </div>
            </div>
          </div>
          <IconButton label={editor.close} size="sm" onClick={guard.close}>
            <XLg size={10} />
          </IconButton>
        </div>

        {/* ── Rail + content ── */}
        <div className="settings-expanded">
          <RailTabs
            tabs={SECTIONS.map((s) => ({ id: s.id, label: names[s.id], icon: <s.icon size={14} /> }))}
            active={section}
            onChange={setSection}
            ariaLabel={editor.rail}
          />

          <div className="pocket-main">
            <div className="settings-scroll" role="tabpanel" aria-label={names[section]}>
              <div className="settings-panel">
                {/* ── Name and look ── */}
                {section === 'identity' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <SettingsHeading>{names.identity}</SettingsHeading>
                    <Input
                      pill
                      value={draft.name}
                      placeholder={text.name}
                      aria-label={text.name}
                      onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                    />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {ACCENT_COLORS.map((c) => {
                        const selected = draft.color === c.name;
                        return (
                          <TooltipBtn
                            key={c.name}
                            tooltip={c.name}
                            aria-pressed={selected}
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
                            tooltip={text.icons[icon]}
                            aria-pressed={selected}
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

                {/* ── Blocked sites ── */}
                {section === 'blocking' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <SettingsHeading>{names.blocking}</SettingsHeading>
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
                              <IconButton label={blocking.removeAria(site)} size="sm" onClick={() => removeDomain(site)}>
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
                          placeholder={blocking.placeholder}
                          aria-label={blocking.aria}
                        />
                      </div>
                      <Button variant="secondary" onClick={addDomain} disabled={!domainInput.trim()}>
                        {blocking.add}
                      </Button>
                    </div>
                    <SegmentedControl
                      ariaLabel={blocking.mode.aria}
                      options={blocking.mode.options}
                      value={draft.blocking.mode}
                      onChange={(mode) =>
                        setDraft((prev) => ({ ...prev, blocking: { ...prev.blocking, mode } }))
                      }
                    />
                    <p className="settings-intro">{hintOf(blocking.mode, draft.blocking.mode)}</p>
                  </section>
                )}

                {/* ── Widgets ── */}
                {section === 'widgets' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <SettingsHeading>{names.widgets}</SettingsHeading>
                    {instances.length === 0 ? (
                      <p className="settings-intro">{text.widgets.empty}</p>
                    ) : (
                      <div className="settings-rows">
                        {instances.map((instance) => (
                          <ToggleRow
                            key={instance.id}
                            label={WIDGET_TITLE_BY_TYPE[instance.type] ?? instance.type}
                            checked={isInstanceVisibleIn(instance.id, draft.widgets)}
                            onChange={(next) => setWidgetShown(instance.id, next)}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* ── Focus Mode ── */}
                {section === 'focus' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <SettingsHeading>{names.focus}</SettingsHeading>
                    <p className="settings-intro">{focus.note}</p>
                    <div className="settings-rows">
                      {FOCUS_PANEL_KEYS.map((key) => (
                        <TriStateRow
                          key={key}
                          label={focus.panels[key]}
                          value={draft.focus.panels[key]}
                          onChange={(v) => setPanel(key, v)}
                        />
                      ))}
                      {Object.entries(focus.toggles).map(([key, label]) => (
                        <TriStateRow
                          key={key}
                          label={label}
                          value={draft.focus[key]}
                          onChange={(v) => setFocusLeaf(key, v)}
                        />
                      ))}
                      {FOCUS_TOP_KEYS.map((key) => (
                        <TriStateRow
                          key={key}
                          label={focus.top[key]}
                          value={draft.focus.top[key]}
                          onChange={(v) => setTop(key, v)}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {/* ── Look Away ── */}
                {section === 'lookAway' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <SettingsHeading>{names.lookAway}</SettingsHeading>
                    <SegmentedControl
                      ariaLabel={names.lookAway}
                      options={text.triState}
                      value={draft.lookAway.mode}
                      onChange={setLookAwayMode}
                    />
                    {draft.lookAway.mode === 'on' && (
                      <Input
                        pill
                        type="number"
                        min={1}
                        value={draft.lookAway.interval ?? ''}
                        placeholder={lookAway.minutes}
                        aria-label={lookAway.minutesAria}
                        suffix={
                          <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--w-ink-4)' }}>{lookAway.unit}</span>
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
                    <SettingsHeading>{names.schedule}</SettingsHeading>
                    <div className="settings-rows">
                      <ToggleRow
                        label={schedule.on.label}
                        hint={schedule.on.hint}
                        checked={draft.schedule.enabled}
                        onChange={setScheduleEnabled}
                      />
                    </div>
                    <SettingsField label={schedule.days}>
                      <DayPicker
                        ariaLabel={schedule.daysAria}
                        value={draft.schedule.days}
                        disabled={!draft.schedule.enabled}
                        onChange={setScheduleDays}
                      />
                    </SettingsField>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 24px' }}>
                      {['start', 'end'].map((key) => (
                        <SettingsField key={key} label={schedule[key].label}>
                          <SegmentedDateTime
                            mode="time"
                            ariaLabel={schedule[key].aria}
                            time={draft.schedule[key] ?? ''}
                            disabled={!draft.schedule.enabled}
                            onTimeChange={(value) => setScheduleTime(key, value)}
                          />
                        </SettingsField>
                      ))}
                    </div>
                  </section>
                )}

                {/* ── More ── */}
                {section === 'more' && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <SettingsHeading>{names.more}</SettingsHeading>
                    <div className="settings-rows">
                      {/* The profile in use leaves Strict mode only by typing and holding. */}
                      <ToggleRow
                        label={more.strict.label}
                        hint={locked ? more.strict.inUse : more.strict.hint}
                        disabled={locked}
                        checked={draft.strict.enabled}
                        onChange={(next) => setDraft((prev) => ({ ...prev, strict: { enabled: next } }))}
                      />
                      <ToggleRow
                        label={more.ai.label}
                        checked={draft.allowAiSwitch}
                        onChange={(next) => setDraft((prev) => ({ ...prev, allowAiSwitch: next }))}
                      />
                      {/* Off is stored as unset, so it does not count as an override. */}
                      <ToggleRow
                        label={more.quiet.label}
                        hint={more.quiet.hint}
                        checked={draft.quiet === true}
                        onChange={(next) => setDraft((prev) => ({ ...prev, quiet: next || undefined }))}
                      />
                    </div>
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
          {guard.leaving ? (
            <DiscardQuestion guard={guard} />
          ) : (
            <>
              <Button variant="ghost" onClick={guard.close}>
                {BUTTONS.cancel}
              </Button>
              <Button variant="primary" onClick={save} disabled={!draft.name.trim()}>
                {BUTTONS.save}
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
