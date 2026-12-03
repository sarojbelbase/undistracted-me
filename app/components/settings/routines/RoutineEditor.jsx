import { useState } from 'react';
import {
  PlusLg,
  LightningCharge,
  XLg,
  CheckLg,
} from 'react-bootstrap-icons';
import { Modal } from '../../ui/Modal';
import { AddDialogHeader } from '../../ui/AddDialogHeader';
import { Button } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { Input } from '../../ui/Input';
import { Toggle } from '../../ui/Toggle';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Select } from '../../ui/Select';
import { TintedChip } from '../../ui/TintedChip';
import { TooltipBtn } from '../../ui/TooltipBtn';
import { ProfileIcon, SectionLabel, colorHex } from '../profileVisuals';
import {
  ROUTINE_TRIGGER_TYPES,
  ROUTINE_ACTION_TYPES,
  ROUTINE_FOCUS_KEYS,
} from '../../../profiles/routines';
import { PROFILE_ICONS } from '../../../profiles/schema';
import { ACCENT_COLORS } from '../../../theme';
import { CARD_STYLES } from '../../../theme/profiles';
import { TRIGGER_LABELS, WEEKDAYS, FOCUS_KEY_LABELS } from './labels';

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

export function RoutineEditor({ routine, profiles, instances, isDark, onClose, onSave }) {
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
        title={routine ? 'Edit routine' : 'New routine'}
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
