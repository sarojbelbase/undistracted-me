/**
 * RoutineEditor: create or change one routine.
 *
 * Works on its own copy and hands it over on Save, so Cancel never leaves a
 * trace. `isNew` is set for a blank routine and for a template: both read "New
 * routine" and are only stored once they are saved.
 *
 * @since 5.1.0
 */
import { useState } from 'react';
import { CheckLg, LightningCharge } from '../../../icons';
import { DayPicker } from '../../ui/DayPicker';
import { Input } from '../../ui/Input';
import { SegmentedDateTime } from '../../ui/SegmentedDateTime';
import { SettingsField, SettingsSection, SettingsToggleRow } from '../../ui/SettingsSection';
import { TooltipBtn } from '../../ui/TooltipBtn';
import { ProfileIcon, colorHex } from '../profileVisuals';
import { runsWithoutNewTab } from '../../../profiles/routines';
import { PROFILE_ICONS } from '../../../profiles/schema';
import { ACCENT_COLORS } from '../../../theme';
import { ActionList } from './ActionList';
import { ROUTINES_COPY as COPY } from './copy';
import { FieldNote } from './FieldNote';
import { FormDialog } from './FormDialog';
import { TRIGGER_OPTIONS, siteName } from './labels';
import { TilePicker } from './TilePicker';
import { useRadioKeys } from './useRadioKeys';

// ─── Helpers ──────────────────────────────────────────────────────────────────

let keys = 0;
const withKey = (action) => ({
  key: `action-${(keys += 1)}`,
  type: action.type,
  params: { ...action.params },
});

const freshRoutine = () => ({
  id: `rout_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
  name: '',
  enabled: true,
  icon: 'star',
  color: 'Cocoa',
  trigger: { type: 'manual', time: null, days: [] },
  actions: [],
});

const draftOf = (routine) => ({
  ...routine,
  trigger: { ...routine.trigger, days: [...(routine.trigger.days ?? [])] },
  actions: routine.actions.map(withKey),
});

/** Picking a type fills in a sensible start and keeps whatever was set before. */
function pickTrigger(trigger, type) {
  if (type === 'battery') return { ...trigger, type, level: trigger.level ?? 20 };
  if (type === 'schedule' && !trigger.time && trigger.days.length === 0) {
    return { ...trigger, type, time: '09:00', days: [1, 2, 3, 4, 5] };
  }
  return { ...trigger, type };
}

// ─── Fields ───────────────────────────────────────────────────────────────────

/** What the chosen trigger still needs to know. Manual and Profile need nothing. */
function TriggerFields({ trigger, onChange }) {
  switch (trigger.type) {
    case 'schedule':
      return (
        <>
          <SettingsField label={COPY.days.label}>
            <DayPicker value={trigger.days} onChange={(days) => onChange({ days })} ariaLabel={COPY.days.label} />
            {trigger.days.length === 0 ? <FieldNote tone="warn">{COPY.days.none}</FieldNote> : null}
          </SettingsField>
          <SettingsField label={COPY.time.label}>
            <SegmentedDateTime
              mode="time"
              ariaLabel={COPY.time.aria}
              time={trigger.time ?? ''}
              onTimeChange={(time) => onChange({ time })}
            />
            {trigger.time ? null : <FieldNote tone="warn">{COPY.time.none}</FieldNote>}
          </SettingsField>
        </>
      );
    case 'location':
      return (
        <SettingsField label={COPY.city.label}>
          <Input
            pill
            value={trigger.city ?? ''}
            placeholder={COPY.city.placeholder}
            aria-label={COPY.city.label}
            onChange={(e) => onChange({ city: e.target.value })}
          />
        </SettingsField>
      );
    case 'app':
      return (
        <SettingsField label={COPY.site.label}>
          <Input
            pill
            value={trigger.url ?? ''}
            placeholder={COPY.site.placeholder}
            aria-label={COPY.site.label}
            onChange={(e) => onChange({ url: e.target.value })}
          />
        </SettingsField>
      );
    case 'battery':
      return (
        <>
          <SettingsField label={COPY.battery.label}>
            <Input
              pill
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={trigger.level ?? ''}
              aria-label={COPY.battery.label}
              aria-describedby="routine-battery-note"
              suffix={<span className="w-caption">%</span>}
              wrapperStyle={{ width: 96 }}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === '') return onChange({ level: null });
                const num = Number(raw);
                if (!Number.isFinite(num)) return undefined;
                return onChange({ level: Math.min(100, Math.max(0, Math.round(num))) });
              }}
            />
            <FieldNote id="routine-battery-note">{COPY.battery.hint}</FieldNote>
          </SettingsField>
          <SettingsToggleRow
            label={COPY.battery.notCharging}
            ariaLabel={COPY.battery.notCharging}
            checked={trigger.charging === false}
            onChange={(next) => onChange({ charging: next ? false : undefined })}
          />
        </>
      );
    default:
      return null;
  }
}

const HAS_FIELDS = ['schedule', 'location', 'battery', 'app'];

function IconRow({ value, onChange }) {
  const radio = useRadioKeys({ values: PROFILE_ICONS, value, onChange });
  return (
    <div {...radio.group} aria-label={COPY.icon.label} className="rt-look">
      {PROFILE_ICONS.map((icon) => (
        <TooltipBtn key={icon} tooltip={COPY.icon.names[icon]} className="rt-look__icon" {...radio.item(icon)}>
          <ProfileIcon name={icon} size={16} color={icon === value ? 'var(--w-accent)' : 'var(--w-ink-3)'} />
        </TooltipBtn>
      ))}
    </div>
  );
}

const COLOR_NAMES = ACCENT_COLORS.map((c) => c.name);

function ColorRow({ value, isDark, onChange }) {
  const radio = useRadioKeys({ values: COLOR_NAMES, value, onChange });
  return (
    <div {...radio.group} aria-label={COPY.color.label} className="rt-look">
      {ACCENT_COLORS.map((c) => (
        <TooltipBtn
          key={c.name}
          tooltip={c.name}
          className="rt-look__color"
          style={{ backgroundColor: colorHex(c.name, isDark) }}
          {...radio.item(c.name)}
        >
          {c.name === value ? <CheckLg size={12} color={isDark ? (c.darkFg ?? c.fg) : c.fg} /> : null}
        </TooltipBtn>
      ))}
    </div>
  );
}

// ─── The dialog ───────────────────────────────────────────────────────────────

export function RoutineEditor({ routine, isNew, profiles, instances, isDark, onClose, onSave, onOpenFlows }) {
  const [start] = useState(() => draftOf(routine ?? freshRoutine()));
  const [draft, setDraft] = useState(start);
  const [pending, setPending] = useState(null); // an action being filled in, not added yet
  const dirty = pending !== null || JSON.stringify(draft) !== JSON.stringify(start);

  const set = (patch) => setDraft((prev) => ({ ...prev, ...patch }));
  const { trigger } = draft;

  const save = () => {
    if (!draft.name.trim()) return;
    const actions = pending ? [...draft.actions, pending] : draft.actions;
    onSave({
      ...draft,
      // Only the site counts, so "https://github.com/pulls" is stored as "github.com".
      trigger: trigger.type === 'app' ? { ...trigger, url: siteName(trigger.url) } : trigger,
      actions: actions.map(({ type, params }) => ({ type, params })),
    });
  };

  return (
    <FormDialog
      width={520}
      ariaLabel={isNew ? COPY.editor.newTitle : COPY.editor.editAria(routine.name)}
      icon={<LightningCharge size={15} color="var(--w-accent-fg)" />}
      title={isNew ? COPY.editor.newTitle : COPY.editor.editTitle}
      subtitle={COPY.editor.subtitle}
      cancel={COPY.editor.cancel}
      submit={COPY.editor.save}
      submitDisabled={!draft.name.trim()}
      onSubmit={save}
      onClose={onClose}
      dirty={dirty}
    >
      {(leave) => (
        <>
          <SettingsField label={COPY.name.label}>
            <Input
              pill
              value={draft.name}
              placeholder={COPY.name.placeholder}
              aria-label={COPY.name.aria}
              onChange={(e) => set({ name: e.target.value })}
            />
          </SettingsField>

          <SettingsSection title={COPY.when.title}>
            <TilePicker
              ariaLabel={COPY.when.aria}
              options={TRIGGER_OPTIONS}
              value={trigger.type}
              onChange={(type) => set({ trigger: pickTrigger(trigger, type) })}
            />
            {HAS_FIELDS.includes(trigger.type) ? (
              <div className="settings-inline-form">
                <TriggerFields trigger={trigger} onChange={(patch) => set({ trigger: { ...trigger, ...patch } })} />
              </div>
            ) : null}
            {/* A notification runs anywhere, so when even that waits, everything does. */}
            {runsWithoutNewTab(trigger, { type: 'notify' }) ? null : <FieldNote>{COPY.then.needsTab}</FieldNote>}
          </SettingsSection>

          <ActionList
            actions={draft.actions}
            pending={pending}
            trigger={trigger}
            profiles={profiles}
            instances={instances}
            onChange={(actions) => set({ actions })}
            onPendingChange={setPending}
            onAdd={(action) => setDraft((prev) => ({ ...prev, actions: [...prev.actions, withKey(action)] }))}
            onOpenFlows={onOpenFlows && (() => leave(onOpenFlows))}
          />

          <SettingsField label={COPY.icon.label}>
            <IconRow value={draft.icon} onChange={(icon) => set({ icon })} />
          </SettingsField>
          <SettingsField label={COPY.color.label}>
            <ColorRow value={draft.color} isDark={isDark} onChange={(color) => set({ color })} />
          </SettingsField>
        </>
      )}
    </FormDialog>
  );
}
