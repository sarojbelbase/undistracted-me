/**
 * Routines settings tab: lists and edits the active profile's routines, with
 * add/edit/delete/toggle/run. Modeled on Samsung Modes-and-Routines: a trigger
 * ("when") plus a list of actions ("then").
 *
 * The editor edits a local draft and commits on Save. The parent's `onChange`
 * receives the new routines array and persists it immediately via
 * `updateProfile(activeId, { routines })`, so there is no Studio draft to
 * round-trip: the active profile is updated as soon as the editor saves.
 *
 * The "Run" action executes the routine live via `runManualRoutine` and shows a
 * small result preview for `fetchJson` / `embedUrl` actions (a JSON dump or an
 * iframe), matching the Phase 1 scope: these two actions are display-only, not
 * new widgets.
 *
 * @since 4.12.0
 */

import { useState } from 'react';
import {
  PlusLg,
  PlayFill,
  Pencil,
  Trash,
  LightningCharge,
  XLg,
  CheckLg,
} from 'react-bootstrap-icons';
import { Modal } from '../ui/Modal';
import { AddDialogHeader } from '../ui/AddDialogHeader';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { Input } from '../ui/Input';
import { Toggle } from '../ui/Toggle';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Select } from '../ui/Select';
import { TintedChip } from '../ui/TintedChip';
import { TooltipBtn } from '../ui/TooltipBtn';
import { EmptyState } from '../ui/EmptyState';
import { ConfirmButton } from '../ui/ConfirmButton';
import { ProfileIcon, ColorDot, SectionLabel, colorHex } from '../settings/profileVisuals';
import { snackbar } from '../ui/Snackbar';
import { useProfilesStore } from '../../profiles/useProfilesStore';
import { useWidgetInstancesStore } from '../../store/useWidgetInstancesStore';
import { runManualRoutine } from '../../profiles/routinesRuntime';
import { sanitizeUrl } from '../../utilities/sanitize.js';
import {
  ROUTINE_TRIGGER_TYPES,
  ROUTINE_ACTION_TYPES,
  ROUTINE_FOCUS_KEYS,
} from '../../profiles/routines';
import { PROFILE_ICONS } from '../../profiles/schema';
import { ACCENT_COLORS } from '../../theme';
import { CARD_STYLES } from '../../theme/profiles';

// ─── Labels ───────────────────────────────────────────────────────────────────

const TRIGGER_LABELS = {
  manual: 'Manual',
  schedule: 'Schedule',
  profile: 'Profile',
  location: 'Location',
  battery: 'Battery',
  app: 'App',
};

const ACTION_TYPE_LABELS = {
  activateProfile: 'Activate a profile',
  setWidgetVisibility: 'Show or hide widgets',
  applyLayout: 'Apply a widget layout',
  setTheme: 'Change theme',
  notify: 'Send a notification',
  toggleFocusSetting: 'Toggle a Focus setting',
  fetchJson: 'Fetch JSON',
  embedUrl: 'Embed a URL',
  openTab: 'Open a tab',
  openTabGroup: 'Open a tab group',
};

const FOCUS_KEY_LABELS = {
  searchBar: 'Search bar',
  tasks: 'Tasks',
  pomodoro: 'Pomodoro',
  event: 'Calendar events',
  occasion: 'Occasions',
  stock: 'Stocks',
  spotify: 'Spotify',
};

const WEEKDAYS = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

const MODE_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'Auto' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function freshRoutine() {
  return {
    id: `rout_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    enabled: true,
    icon: 'star',
    color: 'Cocoa',
    trigger: { type: 'manual', time: null, days: [] },
    actions: [],
  };
}

/** Sensible empty params for a freshly-added action of the given type. */
function defaultActionParams(type, profiles) {
  const firstProfileId = profiles?.[0]?.id ?? '';
  switch (type) {
    case 'activateProfile':
      return { profileId: firstProfileId };
    case 'setWidgetVisibility':
      return { instanceIds: [], show: true };
    case 'applyLayout':
      return { fromProfileId: firstProfileId };
    case 'setTheme':
      return { accent: '', mode: '', cardStyle: '' };
    case 'notify':
      return { title: '', body: '' };
    case 'toggleFocusSetting':
      return { key: 'searchBar', value: true };
    case 'fetchJson':
    case 'embedUrl':
      return { url: '' };
    case 'openTab':
      return { url: '' };
    case 'openTabGroup':
      return { urls: [], title: '' };
    default:
      return {};
  }
}

function weekdayLabel(days) {
  if (!days?.length) return 'no days';
  return days.map((d) => WEEKDAYS.find((w) => w.value === d)?.label ?? d).join(', ');
}

function triggerSummary(trigger) {
  if (!trigger || trigger.type === 'manual') return 'Manual';
  if (trigger.type === 'profile') return 'When profile activates';
  if (trigger.type === 'location') return `When in ${trigger.city?.trim() || '…'}`;
  if (trigger.type === 'app') {
    const host = (trigger.url ?? '').trim();
    return host ? `When ${host} opens` : 'When a website opens';
  }
  if (trigger.type === 'battery') {
    const level = Number.isInteger(trigger.level) ? trigger.level : '?';
    const charging =
      trigger.charging === true
        ? ' while charging'
        : trigger.charging === false
          ? ' while not charging'
          : '';
    return `When battery ≤ ${level}%${charging}`;
  }
  return `${trigger.time ?? '--:--'} on ${weekdayLabel(trigger.days)}`;
}

function actionSummary(action) {
  if (!action) return '';
  const p = action.params ?? {};
  switch (action.type) {
    case 'activateProfile':
      return 'Activate a profile';
    case 'setWidgetVisibility':
      return `${p.show !== false ? 'Show' : 'Hide'} ${(p.instanceIds ?? []).length} widget(s)`;
    case 'applyLayout':
      return 'Apply a widget layout';
    case 'setTheme':
      return 'Change theme';
    case 'notify':
      return p.title || 'Notify';
    case 'toggleFocusSetting':
      return `${FOCUS_KEY_LABELS[p.key] ?? p.key} ${p.value ? 'on' : 'off'}`;
    case 'fetchJson':
      return p.url || 'Fetch JSON';
    case 'embedUrl':
      return p.url || 'Embed a URL';
    case 'openTab':
      return p.url ? `Open ${p.url}` : 'Open a tab';
    case 'openTabGroup': {
      const n = (p.urls ?? []).length;
      return `Open ${n} tab${n === 1 ? '' : 's'} in a group`;
    }
    default:
      return action.type;
  }
}

// ─── Action editor row ────────────────────────────────────────────────────────

function ActionEditor({ action, profiles, instances, onChange, onParamChange, onRemove }) {
  const params = action.params ?? {};
  const typeOptions = ROUTINE_ACTION_TYPES.map((t) => ({ value: t, label: ACTION_TYPE_LABELS[t] }));
  const profileOptions = profiles.map((p) => ({ value: p.id, label: p.name }));

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: '10px 12px',
        borderRadius: 11,
        background: 'var(--panel-bg)',
        border: '1px solid var(--card-border)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Select
            ariaLabel="Action"
            options={typeOptions}
            value={action.type}
            onChange={(type) => onChange(type, defaultActionParams(type, profiles))}
          />
        </div>
        <IconButton label="Remove action" size="sm" onClick={onRemove}>
          <XLg size={11} />
        </IconButton>
      </div>

      {action.type === 'activateProfile' && (
        <Select
          ariaLabel="Profile to activate"
          placeholder="Choose a profile"
          options={profileOptions}
          value={params.profileId}
          onChange={(v) => onParamChange('profileId', v)}
        />
      )}

      {action.type === 'applyLayout' && (
        <Select
          ariaLabel="Profile layout source"
          placeholder="Choose a profile"
          options={profileOptions}
          value={params.fromProfileId}
          onChange={(v) => onParamChange('fromProfileId', v)}
        />
      )}

      {action.type === 'setWidgetVisibility' && (
        <>
          <SegmentedControl
            ariaLabel="Show or hide"
            inline
            options={[
              { label: 'Show', value: 'show' },
              { label: 'Hide', value: 'hide' },
            ]}
            value={params.show !== false ? 'show' : 'hide'}
            onChange={(v) => onParamChange('show', v === 'show')}
          />
          {instances.length === 0 ? (
            <span style={{ fontSize: 12, color: 'var(--w-ink-4)' }}>No widgets added yet.</span>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {instances.map((inst) => {
                const selected = (params.instanceIds ?? []).includes(inst.id);
                const title = inst.type;
                return (
                  <TintedChip
                    key={inst.id}
                    size="sm"
                    aria-pressed={selected}
                    onClick={() => {
                      const ids = params.instanceIds ?? [];
                      onParamChange(
                        'instanceIds',
                        selected ? ids.filter((id) => id !== inst.id) : [...ids, inst.id],
                      );
                    }}
                    style={
                      selected
                        ? undefined
                        : { background: 'color-mix(in srgb, var(--w-ink-6) 55%, transparent)', color: 'var(--w-ink-3)' }
                    }
                  >
                    {title}
                  </TintedChip>
                );
              })}
            </div>
          )}
        </>
      )}

      {action.type === 'setTheme' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Select
            ariaLabel="Accent"
            placeholder="Accent (unchanged)"
            options={[
              { value: '', label: 'Accent: unchanged' },
              ...ACCENT_COLORS.map((c) => ({ value: c.name, label: c.name })),
            ]}
            value={params.accent ?? ''}
            onChange={(v) => onParamChange('accent', v)}
          />
          <Select
            ariaLabel="Mode"
            placeholder="Mode (unchanged)"
            options={[
              { value: '', label: 'Mode: unchanged' },
              ...MODE_OPTIONS,
            ]}
            value={params.mode ?? ''}
            onChange={(v) => onParamChange('mode', v)}
          />
          <Select
            ariaLabel="Card style"
            placeholder="Card style (unchanged)"
            options={[
              { value: '', label: 'Card style: unchanged' },
              ...CARD_STYLES.map((c) => ({ value: c.id, label: c.label })),
            ]}
            value={params.cardStyle ?? ''}
            onChange={(v) => onParamChange('cardStyle', v)}
          />
        </div>
      )}

      {action.type === 'notify' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Input
            pill
            value={params.title ?? ''}
            placeholder="Notification title"
            aria-label="Notification title"
            onChange={(e) => onParamChange('title', e.target.value)}
          />
          <Input
            pill
            value={params.body ?? ''}
            placeholder="Notification body"
            aria-label="Notification body"
            onChange={(e) => onParamChange('body', e.target.value)}
          />
        </div>
      )}

      {action.type === 'toggleFocusSetting' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Select
              ariaLabel="Focus setting"
              options={ROUTINE_FOCUS_KEYS.map((k) => ({ value: k, label: FOCUS_KEY_LABELS[k] }))}
              value={params.key}
              onChange={(v) => onParamChange('key', v)}
            />
          </div>
          <SegmentedControl
            ariaLabel="On or off"
            inline
            options={[
              { label: 'On', value: 'on' },
              { label: 'Off', value: 'off' },
            ]}
            value={params.value ? 'on' : 'off'}
            onChange={(v) => onParamChange('value', v === 'on')}
          />
        </div>
      )}

      {(action.type === 'fetchJson' || action.type === 'embedUrl') && (
        <Input
          pill
          value={params.url ?? ''}
          placeholder={action.type === 'fetchJson' ? 'https://…/data.json' : 'https://…'}
          aria-label="URL"
          onChange={(e) => onParamChange('url', e.target.value)}
        />
      )}

      {action.type === 'openTab' && (
        <Input
          pill
          value={params.url ?? ''}
          placeholder="https://…"
          aria-label="URL"
          onChange={(e) => onParamChange('url', e.target.value)}
        />
      )}

      {action.type === 'openTabGroup' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <textarea
            value={(params.urls ?? []).join('\n')}
            placeholder={'One URL per line\ne.g. https://…'}
            aria-label="URLs"
            rows={4}
            onChange={(e) =>
              onParamChange(
                'urls',
                e.target.value
                  .split('\n')
                  .map((line) => line.trim())
                  .filter(Boolean),
              )
            }
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '8px 10px',
              borderRadius: 11,
              background: 'var(--panel-bg)',
              border: '1px solid var(--card-border)',
              color: 'var(--w-ink-2)',
              fontSize: 13,
              lineHeight: 1.5,
              fontFamily: 'inherit',
              resize: 'vertical',
              outline: 'none',
            }}
          />
          <Input
            pill
            value={params.title ?? ''}
            placeholder="Group title (optional)"
            aria-label="Group title"
            onChange={(e) => onParamChange('title', e.target.value)}
          />
        </div>
      )}
    </div>
  );
}

// ─── Routine editor dialog ────────────────────────────────────────────────────

function RoutineEditor({ routine, profiles, instances, isDark, onClose, onSave }) {
  const [draft, setDraft] = useState(() =>
    routine
      ? {
          ...routine,
          trigger: { ...routine.trigger, days: [...(routine.trigger.days ?? [])] },
          actions: routine.actions.map((a) => ({ type: a.type, params: { ...a.params } })),
        }
      : freshRoutine(),
  );

  const setTrigger = (patch) =>
    setDraft((prev) => ({ ...prev, trigger: { ...prev.trigger, ...patch } }));

  const toggleDay = (day) =>
    setDraft((prev) => ({
      ...prev,
      trigger: {
        ...prev.trigger,
        days: prev.trigger.days.includes(day)
          ? prev.trigger.days.filter((d) => d !== day)
          : [...prev.trigger.days, day].sort((a, b) => a - b),
      },
    }));

  const addAction = () =>
    setDraft((prev) => ({
      ...prev,
      actions: [...prev.actions, { type: 'notify', params: defaultActionParams('notify', profiles) }],
    }));

  const updateAction = (index, type, params) =>
    setDraft((prev) => ({
      ...prev,
      actions: prev.actions.map((a, i) => (i === index ? { type, params } : a)),
    }));

  const updateActionParam = (index, key, value) =>
    setDraft((prev) => ({
      ...prev,
      actions: prev.actions.map((a, i) =>
        i === index ? { ...a, params: { ...a.params, [key]: value } } : a,
      ),
    }));

  const removeAction = (index) =>
    setDraft((prev) => ({
      ...prev,
      actions: prev.actions.filter((_, i) => i !== index),
    }));

  const commit = () => {
    if (!draft.name.trim()) return;
    onSave(draft);
  };

  return (
    <Modal
      onClose={onClose}
      ariaLabel={routine ? `Edit routine: ${routine.name}` : 'New routine'}
      className="routines-editor-modal"
      style={{
        width: 480,
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: 'calc(100vh - 40px)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <AddDialogHeader
        icon={<LightningCharge size={15} color="var(--w-accent-fg)" />}
        title={routine ? 'Edit Routine' : 'New Routine'}
        subtitle="If this, then that."
        onClose={onClose}
      />

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '14px 16px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <Input
          pill
          autoFocus
          value={draft.name}
          placeholder="Routine name"
          aria-label="Routine name"
          onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
        />

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <SectionLabel>Style</SectionLabel>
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
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <SectionLabel>When</SectionLabel>
          <SegmentedControl
            ariaLabel="Trigger"
            options={ROUTINE_TRIGGER_TYPES.map((t) => ({ value: t, label: TRIGGER_LABELS[t] }))}
            value={draft.trigger.type}
            onChange={(type) => {
              if (type === 'battery') return setTrigger({ type, level: draft.trigger.level ?? 20 });
              if (type === 'app') return setTrigger({ type, url: '' });
              return setTrigger({ type });
            }}
          />
          {draft.trigger.type === 'schedule' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {WEEKDAYS.map(({ value, label }) => {
                  const active = draft.trigger.days.includes(value);
                  return (
                    <TintedChip
                      key={value}
                      size="sm"
                      aria-pressed={active}
                      onClick={() => toggleDay(value)}
                      style={
                        active
                          ? undefined
                          : { background: 'color-mix(in srgb, var(--w-ink-6) 55%, transparent)', color: 'var(--w-ink-3)' }
                      }
                    >
                      {label}
                    </TintedChip>
                  );
                })}
              </div>
              <input
                type="time"
                value={draft.trigger.time ?? ''}
                aria-label="Routine time"
                onChange={(e) => setTrigger({ time: e.target.value === '' ? null : e.target.value })}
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
          )}
          {draft.trigger.type === 'location' && (
            <Input
              pill
              value={draft.trigger.city ?? ''}
              placeholder="City name, e.g. Kathmandu"
              aria-label="City"
              onChange={(e) => setTrigger({ city: e.target.value })}
            />
          )}
          {draft.trigger.type === 'app' && (
            <Input
              pill
              value={draft.trigger.url ?? ''}
              placeholder="Website, e.g. github.com"
              aria-label="Website"
              onChange={(e) => setTrigger({ url: e.target.value })}
            />
          )}
          {draft.trigger.type === 'battery' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Input
                pill
                type="number"
                min={0}
                max={100}
                value={draft.trigger.level ?? ''}
                placeholder="Threshold"
                aria-label="Battery level threshold"
                suffix={
                  <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--w-ink-4)' }}>%</span>
                }
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === '') return setTrigger({ level: null });
                  const num = Number(raw);
                  if (!Number.isFinite(num)) return;
                  setTrigger({ level: Math.min(100, Math.max(0, Math.round(num))) });
                }}
              />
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
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--w-ink-2)' }}>
                  Only while not charging
                </span>
                <Toggle
                  checked={draft.trigger.charging === false}
                  ariaLabel="Only while not charging"
                  onChange={(next) => setTrigger({ charging: next ? false : undefined })}
                />
              </div>
            </div>
          )}
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <SectionLabel>Then</SectionLabel>
          {draft.actions.length === 0 && (
            <span style={{ fontSize: 12, color: 'var(--w-ink-4)', padding: '2px 0' }}>
              No actions yet.
            </span>
          )}
          {draft.actions.map((action, i) => (
            <ActionEditor
              key={i}
              action={action}
              profiles={profiles}
              instances={instances}
              onChange={(type, params) => updateAction(i, type, params)}
              onParamChange={(key, value) => updateActionParam(i, key, value)}
              onRemove={() => removeAction(i)}
            />
          ))}
          <Button variant="secondary" onClick={addAction}>
            <PlusLg size={13} style={{ marginRight: 6 }} />
            Add action
          </Button>
        </section>
      </div>

      <div
        style={{
          flexShrink: 0,
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 8,
          padding: '12px 16px 16px',
          borderTop: '1.5px solid var(--w-divider)',
          background: 'var(--card-bg)',
        }}
      >
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" onClick={commit} disabled={!draft.name.trim()}>
          Save
        </Button>
      </div>
    </Modal>
  );
}

// ─── Result preview modal ─────────────────────────────────────────────────────

function ResultModal({ result, onClose }) {
  const preStyle = {
    margin: 0,
    padding: 12,
    background: 'var(--w-surface-2)',
    borderRadius: 10,
    fontSize: 11,
    lineHeight: 1.5,
    overflow: 'auto',
    maxHeight: 280,
    color: 'var(--w-ink-2)',
  };

  return (
    <Modal
      onClose={onClose}
      ariaLabel="Routine result"
      className="routines-result-modal"
      style={{
        width: 520,
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: 'calc(100vh - 40px)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <AddDialogHeader
        icon={<LightningCharge size={15} color="var(--w-accent-fg)" />}
        title={result.name}
        subtitle="Result"
        onClose={onClose}
      />
      <div
        style={{
          padding: '14px 16px 16px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {result.previews.map((p, i) => {
          if (p.type === 'embedUrl') {
            const safeUrl = sanitizeUrl(p.url);
            if (!safeUrl) {
              return (
                <pre key={i} style={preStyle}>
                  {`Error: ${p.detail || 'Unsafe URL'}`}
                </pre>
              );
            }
            return (
              <iframe
                key={i}
                src={safeUrl}
                title="Embedded content"
                sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer"
                loading="lazy"
                style={{
                  width: '100%',
                  height: 320,
                  border: '1px solid var(--card-border)',
                  borderRadius: 10,
                  background: '#fff',
                }}
              />
            );
          }
          return (
            <pre key={i} style={preStyle}>
              {p.ok ? JSON.stringify(p.data, null, 2) : `Error: ${p.detail}`}
            </pre>
          );
        })}
      </div>
    </Modal>
  );
}

// ─── Section ──────────────────────────────────────────────────────────────────

export function RoutinesSection({ routines, onChange, isDark }) {
  const profiles = useProfilesStore((s) => s.profiles);
  const instances = useWidgetInstancesStore((s) => s.instances);

  const [editing, setEditing] = useState(null); // { mode: 'create' } | { mode: 'edit', routine }
  const [result, setResult] = useState(null);

  const list = Array.isArray(routines) ? routines : [];

  const upsert = (routine) => {
    const exists = list.some((r) => r.id === routine.id);
    onChange(exists ? list.map((r) => (r.id === routine.id ? routine : r)) : [...list, routine]);
    setEditing(null);
  };

  const remove = (id) => onChange(list.filter((r) => r.id !== id));

  const setEnabled = (id, enabled) =>
    onChange(list.map((r) => (r.id === id ? { ...r, enabled } : r)));

  const run = async (routine) => {
    try {
      const results = await runManualRoutine(routine);
      const previews = results.filter((r) => r.type === 'fetchJson' || r.type === 'embedUrl');
      if (previews.length > 0) {
        setResult({ name: routine.name, previews });
      } else {
        snackbar(`Ran ${routine.name}.`);
      }
    } catch {
      snackbar(`Could not run ${routine.name}.`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {list.length === 0 ? (
        <EmptyState
          icon={<LightningCharge size={22} color="var(--w-ink-3)" />}
          title="No routines"
          text="Automate this profile with an if-this-then-that rule."
          action={<Button onClick={() => setEditing({ mode: 'create' })}>New Routine</Button>}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {list.map((routine) => (
            <div
              key={routine.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                background: 'var(--panel-bg)',
                border: '1px solid var(--card-border)',
                borderRadius: 10,
              }}
            >
              <ColorDot color={routine.color} isDark={isDark} />
              <ProfileIcon name={routine.icon} size={14} />
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--w-ink-1)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {routine.name}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    color: 'var(--w-ink-4)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {triggerSummary(routine.trigger)}
                  {routine.actions.length > 0 &&
                    ` · ${routine.actions.map(actionSummary).join(', ')}`}
                </span>
              </div>
              <IconButton label={`Run ${routine.name}`} size="sm" onClick={() => run(routine)}>
                <PlayFill size={13} />
              </IconButton>
              <IconButton
                label={`Edit ${routine.name}`}
                size="sm"
                onClick={() => setEditing({ mode: 'edit', routine })}
              >
                <Pencil size={13} />
              </IconButton>
              <ConfirmButton danger label="Delete routine" onConfirm={() => remove(routine.id)}>
                <Trash size={13} />
              </ConfirmButton>
              <Toggle
                checked={routine.enabled}
                ariaLabel={`Enable ${routine.name}`}
                onChange={(next) => setEnabled(routine.id, next)}
              />
            </div>
          ))}
        </div>
      )}

      {list.length > 0 && (
        <div style={{ marginTop: 4 }}>
          <Button variant="secondary" onClick={() => setEditing({ mode: 'create' })}>
            New Routine
          </Button>
        </div>
      )}

      {editing && (
        <RoutineEditor
          routine={editing.mode === 'edit' ? editing.routine : null}
          profiles={profiles}
          instances={instances}
          isDark={isDark}
          onClose={() => setEditing(null)}
          onSave={upsert}
        />
      )}

      {result && <ResultModal result={result} onClose={() => setResult(null)} />}
    </div>
  );
}
