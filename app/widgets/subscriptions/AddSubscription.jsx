import { useState } from 'react';
import dayjs from 'dayjs';
import { CreditCard2FrontFill } from 'react-bootstrap-icons';
import { Modal } from '../../components/ui/Modal';
import { AddDialogHeader } from '../../components/ui/AddDialogHeader';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsToggleRow } from '../../components/ui/SettingsSection';
import { PRESETS, PRESET_MAP } from './presets';
import { CURRENCIES, CYCLES } from './constants';

const CURRENCY_OPTIONS = CURRENCIES.map((c) => ({ value: c, label: c }));
const CYCLE_OPTIONS = CYCLES.map((c) => ({ label: c.label, value: c.id }));

/**
 * Add or edit a subscription. `initial` is an existing subscription (edit)
 * with `nextDate` = its next bill as YYYY-MM-DD, or undefined (add).
 */
export const AddSubscription = ({ initial, defaultCurrency = 'USD', onSave, onClose }) => {
  const [presetId, setPresetId] = useState(initial?.presetId ?? null);
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [currency, setCurrency] = useState(initial?.currency ?? defaultCurrency);
  const [cycle, setCycle] = useState(initial?.cycle ?? 'monthly');
  const [date, setDate] = useState(
    initial?.nextDate ?? dayjs().add(1, 'day').format('YYYY-MM-DD'),
  );
  const [dateTouched, setDateTouched] = useState(false);
  const [paused, setPaused] = useState(initial?.paused ?? false);

  const pick = (p) => {
    const prev = PRESET_MAP[presetId]?.name;
    setPresetId(p.id);
    if (!name || name === prev) setName(p.name);
  };

  const onName = (v) => {
    setName(v);
    if (presetId && v !== PRESET_MAP[presetId].name) setPresetId(null);
  };

  const canSave = name.trim() && amount !== '' && Number(amount) >= 0 && date;

  const submit = (e) => {
    e.preventDefault();
    if (!canSave) return;
    onSave({
      id: initial?.id ?? crypto.randomUUID(),
      presetId,
      name: name.trim(),
      amount: Number(amount),
      currency,
      cycle,
      // Keep the original anchor unless the date was edited (avoids month-end drift).
      startDate: initial && !dateTouched ? initial.startDate : date,
      paused,
    });
    onClose();
  };

  return (
    <Modal
      onClose={onClose}
      className="w-[380px] max-w-[calc(100vw-2rem)] flex flex-col"
      ariaLabel={initial ? 'Edit subscription' : 'Add subscription'}
    >
      <AddDialogHeader
        icon={<CreditCard2FrontFill size={14} />}
        title={initial ? 'Edit subscription' : 'Add subscription'}
        subtitle={initial ? 'Update the plan details' : 'Track a recurring bill'}
        onClose={onClose}
      />
      <form onSubmit={submit} className="flex flex-col gap-4 px-4 py-4">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <Button
              key={p.id}
              type="button"
              variant={presetId === p.id ? 'soft' : 'ghost'}
              size="sm"
              aria-pressed={presetId === p.id}
              onClick={() => pick(p)}
            >
              {p.name}
            </Button>
          ))}
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="w-label">Name</span>
          <Input
            pill
            value={name}
            onChange={(e) => onName(e.target.value)}
            placeholder="Netflix, iCloud, gym…"
            autoFocus
          />
        </label>

        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1.5">
            <span className="w-label">Price</span>
            <Input
              pill
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
          </label>
          <label className="flex w-24 flex-col gap-1.5">
            <span className="w-label">Currency</span>
            <Select
              options={CURRENCY_OPTIONS}
              value={currency}
              onChange={setCurrency}
              ariaLabel="Currency"
            />
          </label>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="w-label">Billed</span>
          <SegmentedControl
            label="Billed"
            options={CYCLE_OPTIONS}
            value={cycle}
            onChange={setCycle}
            size="sm"
          />
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="w-label">Next bill on</span>
          <Input
            pill
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setDateTouched(true);
            }}
          />
        </label>

        {initial && (
          <SettingsToggleRow
            label="Paused"
            hint="Paused subscriptions stay listed but do not count toward the total."
            checked={paused}
            onChange={(next) => setPaused(next)}
            ariaLabel="Paused"
          />
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={!canSave}>
            {initial ? 'Save changes' : 'Add subscription'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
