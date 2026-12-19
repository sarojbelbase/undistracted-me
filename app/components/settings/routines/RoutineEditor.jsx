import { SettingsHeading } from '../../ui/SettingsSection';
import { useState } from 'react';
import { LightningCharge, CheckLg, CaretDownFill } from '../../../icons';
import { Modal } from '../../ui/Modal';
import { AddDialogHeader } from '../../ui/AddDialogHeader';
import { Button } from '../../ui/Button';
import { Input } from '../../ui/Input';
import { Toggle } from '../../ui/Toggle';
import { TintedChip } from '../../ui/TintedChip';
import { TooltipBtn } from '../../ui/TooltipBtn';
import { IconTile } from '../../ui/IconTile';
import { ProfileIcon, colorHex } from '../profileVisuals';
import { PROFILE_ICONS } from '../../../profiles/schema';
import { ACCENT_COLORS } from '../../../theme';
import { WEEKDAYS } from './labels';
import { TriggerPicker } from './TriggerPicker';
import { ActionList } from './ActionList';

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

// ─── Routine editor dialog ────────────────────────────────────────────────────

export function RoutineEditor({ routine, profiles, instances, isDark, onClose, onSave, onOpenFlows }) {
  const [draft, setDraft] = useState(() =>
    routine
      ? {
          ...routine,
          trigger: { ...routine.trigger, days: [...(routine.trigger.days ?? [])] },
          actions: routine.actions.map((a) => ({ type: a.type, params: { ...a.params } })),
        }
      : freshRoutine(),
  );
  const [appearanceOpen, setAppearanceOpen] = useState(false);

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

  const setActions = (actions) => setDraft((prev) => ({ ...prev, actions }));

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

      <div className="rt-editor__body">
        <Input
          pill
          autoFocus
          value={draft.name}
          placeholder="Routine name"
          aria-label="Routine name"
          onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
        />

        <section className="rt-editor__section">
          <SettingsHeading>When</SettingsHeading>
          <TriggerPicker
            value={draft.trigger.type}
            onChange={(type) => {
              if (type === 'battery') return setTrigger({ type, level: draft.trigger.level ?? 20 });
              if (type === 'app') return setTrigger({ type, url: '' });
              return setTrigger({ type });
            }}
          />
          {draft.trigger.type === 'schedule' && (
            <div className="rt-editor__stack">
              <div className="rt-editor__chips">
                {WEEKDAYS.map(({ value, label }) => {
                  const active = draft.trigger.days.includes(value);
                  return (
                    <TintedChip
                      key={value}
                      size="sm"
                      className="rt-chip"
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
                className="rt-time-input"
                value={draft.trigger.time ?? ''}
                aria-label="Routine time"
                onChange={(e) => setTrigger({ time: e.target.value === '' ? null : e.target.value })}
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
            <div className="rt-editor__stack">
              <Input
                pill
                type="number"
                min={0}
                max={100}
                value={draft.trigger.level ?? ''}
                placeholder="Threshold"
                aria-label="Battery level threshold"
                suffix={
                  <span className="rt-editor__suffix">%</span>
                }
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === '') return setTrigger({ level: null });
                  const num = Number(raw);
                  if (!Number.isFinite(num)) return;
                  setTrigger({ level: Math.min(100, Math.max(0, Math.round(num))) });
                }}
              />
              <div className="rt-editor__card">
                <span className="rt-editor__card-label">Only while not charging</span>
                <Toggle
                  checked={draft.trigger.charging === false}
                  ariaLabel="Only while not charging"
                  onChange={(next) => setTrigger({ charging: next ? false : undefined })}
                />
              </div>
            </div>
          )}
        </section>

        <section className="rt-editor__section">
          <SettingsHeading>Then</SettingsHeading>
          <ActionList
            actions={draft.actions}
            trigger={draft.trigger}
            profiles={profiles}
            instances={instances}
            onChange={setActions}
            onOpenFlows={onOpenFlows}
          />
        </section>

        <section className="rt-editor__section">
          <SettingsHeading>Appearance</SettingsHeading>
          <Button variant="bare"
            type="button"
            className="rt-appearance"
            aria-expanded={appearanceOpen}
            aria-label="Appearance"
            onClick={() => setAppearanceOpen((o) => !o)}
          >
            <IconTile size="sm" tone="solid" color={colorHex(draft.color, isDark)}>
              <ProfileIcon name={draft.icon} size={11} color="var(--w-on-solid)" />
            </IconTile>
            <CaretDownFill size={11} className="rt-appearance__caret" aria-hidden="true" />
          </Button>
          {appearanceOpen && (
            <div className="rt-appearance__body">
              <div className="rt-appearance__group">
                <span className="rt-appearance__label">Icon</span>
                <div className="rt-appearance__row">
                  {PROFILE_ICONS.map((icon) => {
                    const selected = draft.icon === icon;
                    return (
                      <TooltipBtn
                        key={icon}
                        tooltip={icon}
                        onClick={() => setDraft((prev) => ({ ...prev, icon }))}
                        className={`rt-picker-icon${selected ? ' rt-picker-icon--selected' : ''}`}
                        aria-pressed={selected}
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
              </div>
              <div className="rt-appearance__group">
                <span className="rt-appearance__label">Color</span>
                <div className="rt-appearance__row">
                  {ACCENT_COLORS.map((c) => {
                    const selected = draft.color === c.name;
                    return (
                      <TooltipBtn
                        key={c.name}
                        tooltip={c.name}
                        onClick={() => setDraft((prev) => ({ ...prev, color: c.name }))}
                        className={`rt-picker-color${selected ? ' rt-picker-color--selected' : ''}`}
                        aria-pressed={selected}
                        style={{
                          '--swatch': colorHex(c.name, isDark),
                          '--swatch-fg': isDark ? (c.darkFg ?? c.fg) : c.fg,
                        }}
                      >
                        {selected && <CheckLg size={12} className="rt-picker-color__check" />}
                      </TooltipBtn>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="rt-editor__footer">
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
