/**
 * RoutineEditor: create or change one routine, in three steps: when it runs, what
 * it does and what it is called.
 *
 * Works on its own copy and hands it over on Save, so Cancel never leaves a
 * trace. `isNew` is set for a blank routine and for a template: both read "New
 * routine" and are only stored once they are saved. A template and a stored
 * routine can be saved from any step. Test runs the copy as it is.
 *
 * @since 5.1.0
 */
import { useState } from 'react';
import { CheckLg, LightningCharge } from '../../../icons';
import { Button } from '../../ui/Button';
import { DayPicker } from '../../ui/DayPicker';
import { DraftCard } from '../../ui/DraftCard';
import { FieldNote } from '../../ui/FieldNote';
import { IconTile } from '../../ui/IconTile';
import { Input } from '../../ui/Input';
import { SegmentedDateTime } from '../../ui/SegmentedDateTime';
import { SettingsField, SettingsToggleRow } from '../../ui/SettingsSection';
import { StepDialog } from '../../ui/StepDialog';
import { TilePicker } from '../../ui/TilePicker';
import { TooltipBtn } from '../../ui/TooltipBtn';
import { useRadioKeys } from '../../ui/useRadioKeys';
import { ProfileIcon, colorHex } from '../profileVisuals';
import { useFlowsStore } from '../../../flows/useFlowsStore';
import { runsWithoutNewTab } from '../../../profiles/routines';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { ICON_NAMES } from '../../../constants/copy';
import { ACCENT_COLORS } from '../../../theme';
import { ActionStep, firstPage, withKey } from './ActionStep';
import { ROUTINES_COPY as COPY } from './copy';
import { TRIGGER_OPTIONS, actionDetail, routineSummary, siteName, suggestName, triggerReady } from './labels';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const freshRoutine = () => ({
  id: `rout_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
  name: null, // until somebody types one, see suggestName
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

// A routine has no account, so no Google picture.
const ROUTINE_ICONS = Object.keys(ICON_NAMES).filter((icon) => icon !== 'picture');

function IconRow({ value, onChange }) {
  const radio = useRadioKeys({ values: ROUTINE_ICONS, value, onChange });
  return (
    <div {...radio.group} aria-label={COPY.icon.label} className="rt-look">
      {ROUTINE_ICONS.map((icon) => (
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

export function RoutineEditor({ routine, isNew, profiles, isDark, onClose, onSave, onTest, onOpenFlows }) {
  const flows = useFlowsStore((s) => s.flows);
  const clockFormat = useSettingsStore((s) => s.clockFormat);
  const [start] = useState(() => draftOf(routine ?? freshRoutine()));
  const [draft, setDraft] = useState(start);
  // What is missing comes first: a trigger that can never fire, then an action
  // with nothing in it. A routine that is fine opens on its first step.
  const isReady = (action) => actionDetail(action, flows, profiles) !== '';
  const [opening] = useState(() => {
    const page = firstPage(start.actions, isReady);
    const late = routine && triggerReady(start.trigger) && page !== 'list';
    return { page, step: late ? 'then' : 'when' };
  });
  const [page, setPage] = useState(opening.page);

  const set = (patch) => setDraft((prev) => ({ ...prev, ...patch }));
  const { trigger, actions } = draft;
  // A routine nobody named is called after what it does.
  const name = draft.name ?? suggestName(draft, { flows, profiles });

  const finished = () => ({
    ...draft,
    name: name.trim(),
    // Only the site counts, so "https://github.com/pulls" is stored as "github.com".
    trigger: trigger.type === 'app' ? { ...trigger, url: siteName(trigger.url) } : trigger,
    actions: actions.map(({ type, params }) => ({ type, params })),
  });

  // A switch reloads the page and what was not saved yet would be gone.
  const switches = actions.some((a) => a.type === 'activateProfile');

  const steps = [
    {
      id: 'when',
      label: COPY.when.title,
      hint: COPY.when.hint,
      content: (
        <>
          <TilePicker
            className="rt-when"
            ariaLabel={COPY.when.aria}
            options={TRIGGER_OPTIONS}
            value={trigger.type}
            onChange={(type) => set({ trigger: pickTrigger(trigger, type) })}
          />
          <TriggerFields trigger={trigger} onChange={(patch) => set({ trigger: { ...trigger, ...patch } })} />
          {/* A notification runs anywhere, so when even that waits, everything does. */}
          {runsWithoutNewTab(trigger, { type: 'notify' }) ? null : <FieldNote>{COPY.then.needsTab}</FieldNote>}
        </>
      ),
    },
    {
      id: 'then',
      label: COPY.then.title,
      hint: COPY.then.hint,
      // A stored one may hold an action that broke later. It can still be renamed.
      valid: actions.length > 0 && (Boolean(routine) || actions.every(isReady)),
      content: (leave) => (
        <ActionStep
          actions={actions}
          page={page}
          onPage={setPage}
          trigger={trigger}
          profiles={profiles}
          onChange={(next) => set({ actions: next })}
          onOpenFlows={onOpenFlows && (() => leave(onOpenFlows))}
        />
      ),
    },
    {
      id: 'name',
      label: COPY.name.label,
      hint: COPY.name.hint,
      valid: name.trim() !== '',
      content: (
        <>
          <DraftCard
            tile={(
              <IconTile size="lg" tone="solid" color={colorHex(draft.color, isDark)}>
                <ProfileIcon name={draft.icon} size={15} color="var(--w-on-solid)" />
              </IconTile>
            )}
            title={name}
            text={routineSummary({ ...draft, name }, { flows, profiles, clockFormat })}
          />
          <SettingsField label={COPY.name.label}>
            <Input
              pill
              value={name}
              placeholder={COPY.name.placeholder}
              aria-label={COPY.name.aria}
              onChange={(e) => set({ name: e.target.value })}
            />
          </SettingsField>
          <SettingsField label={COPY.icon.label}>
            <IconRow value={draft.icon} onChange={(icon) => set({ icon })} />
          </SettingsField>
          <SettingsField label={COPY.color.label}>
            <ColorRow value={draft.color} isDark={isDark} onChange={(color) => set({ color })} />
          </SettingsField>
        </>
      ),
    },
  ];

  return (
    <StepDialog
      ariaLabel={isNew ? COPY.editor.newTitle : COPY.editor.editAria(routine.name)}
      icon={<LightningCharge size={15} color="var(--w-accent-fg)" />}
      title={isNew ? COPY.editor.newTitle : COPY.editor.editTitle}
      steps={steps}
      start={opening.step}
      submit={isNew ? COPY.editor.add : COPY.editor.save}
      onSubmit={() => onSave(finished())}
      anytime={Boolean(routine)}
      dirty={JSON.stringify(draft) !== JSON.stringify(start)}
      extra={actions.length > 0 ? (
        <Button
          variant="ghost"
          disabled={switches || !actions.some(isReady)}
          title={switches ? COPY.editor.testSwitch : COPY.editor.testHint}
          onClick={() => onTest(finished())}
        >
          {COPY.editor.test}
        </Button>
      ) : null}
      onClose={onClose}
    />
  );
}
