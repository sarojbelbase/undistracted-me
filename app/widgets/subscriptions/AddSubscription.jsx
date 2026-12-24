import { useState } from 'react';
import dayjs from 'dayjs';
import { CreditCard2FrontFill } from '../../icons';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SegmentedDateTime } from '../../components/ui/SegmentedDateTime';
import { SettingsField } from '../../components/ui/SettingsSection';
import { StepDialog } from '../../components/ui/StepDialog';
import { CURRENCY_LIMIT, currencyOptions, moneySign } from '../../data/currencies';
import { Avatar } from './Avatar';
import { SUBSCRIPTIONS_COPY } from './copy';
import { PRESETS, PRESET_MAP } from './presets';
import { billWords, CYCLES, nextRenewal } from './utils';

const copy = SUBSCRIPTIONS_COPY.dialog;
const CYCLE_OPTIONS = CYCLES.map((c) => ({ label: c.label, value: c.id }));
const ICON = <CreditCard2FrontFill size={15} />;

/** Price, how often and the next bill: the second step, and most of the edit page. */
function CostFields({ form, set, currencies }) {
  const today = dayjs();
  const next = form.date ? nextRenewal(form.date, form.cycle, today) : null;
  return (
    <>
      <div className="sub-form__pair">
        <SettingsField label={copy.price}>
          <Input
            pill
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            prefix={moneySign(form.currency)}
            gap="6px"
            value={form.amount}
            onChange={(e) => set({ amount: e.target.value })}
            placeholder="0.00"
            aria-label={copy.price}
          />
        </SettingsField>
        <SettingsField label={copy.currency}>
          <Select
            options={currencyOptions(currencies)}
            limit={CURRENCY_LIMIT}
            value={form.currency}
            onChange={(currency) => set({ currency })}
            ariaLabel={copy.currency}
          />
        </SettingsField>
      </div>
      <SettingsField label={copy.cycle}>
        <SegmentedControl
          options={CYCLE_OPTIONS}
          value={form.cycle}
          onChange={(cycle) => set({ cycle })}
          size="sm"
          ariaLabel={copy.cycle}
        />
      </SettingsField>
      <SettingsField label={copy.date}>
        <SegmentedDateTime
          mode="date"
          date={form.date}
          onDateChange={(date) => set({ date })}
          ariaLabel={copy.date}
        />
        <p className="w-caption sub-form__when" role="status">
          {next ? copy.then(billWords(next.diff(today.startOf('day'), 'day')), SUBSCRIPTIONS_COPY.every[form.cycle]) : ' '}
        </p>
      </SettingsField>
    </>
  );
}

/**
 * Add or edit a subscription. `initial` is an existing subscription (edit)
 * with `nextDate` = its next bill as YYYY-MM-DD, or undefined (add).
 * `currencies` are the ones already in use, most used first.
 */
export const AddSubscription = ({ initial, currencies = [], onSave, onClose }) => {
  const [start] = useState(() => ({
    presetId: initial?.presetId ?? null,
    name: initial?.name ?? '',
    amount: initial ? String(initial.amount) : '',
    currency: initial?.currency ?? currencies[0] ?? 'USD',
    cycle: initial?.cycle ?? 'monthly',
    date: initial?.nextDate ?? dayjs().add(1, 'day').format('YYYY-MM-DD'),
  }));
  const [form, setForm] = useState(start);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const onName = (name) => set({ name, presetId: PRESETS.find((p) => p.name === name)?.id ?? null });

  const named = form.name.trim() !== '';
  const priced = form.amount !== '' && Number(form.amount) >= 0 && !!form.date;

  const save = () => {
    const { nextDate, ...before } = initial ?? {};
    onSave({
      ...before,
      id: initial?.id ?? crypto.randomUUID(),
      presetId: form.presetId,
      name: form.name.trim(),
      amount: Number(form.amount),
      currency: form.currency,
      cycle: form.cycle,
      // Keep the original anchor unless the date was edited (avoids month-end drift).
      startDate: initial && form.date === start.date ? initial.startDate : form.date,
      paused: initial?.paused ?? false,
    });
    onClose();
  };

  const nameField = (
    <SettingsField label={copy.name}>
      <Input
        pill
        value={form.name}
        onChange={(e) => onName(e.target.value)}
        placeholder={copy.namePlaceholder}
        aria-label={copy.name}
      />
    </SettingsField>
  );
  const cost = <CostFields form={form} set={set} currencies={currencies} />;
  const common = {
    icon: ICON,
    dirty: Object.keys(start).some((k) => form[k] !== start[k]),
    onClose,
    onSubmit: save,
  };

  if (initial) {
    return (
      <StepDialog {...common} title={copy.edit.title} subtitle={copy.cost.hint} submit={copy.edit.submit} valid={named && priced}>
        {nameField}
        {cost}
      </StepDialog>
    );
  }

  return (
    <StepDialog
      {...common}
      title={copy.add.title}
      submit={copy.add.submit}
      steps={[
        {
          id: 'what',
          ...copy.what,
          valid: named,
          content: (
            <>
              {nameField}
              <SettingsField label={copy.popular}>
                <div className="um-picks">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="um-pick"
                      aria-pressed={form.presetId === p.id}
                      onClick={() => set({ presetId: p.id, name: PRESET_MAP[p.id].name })}
                    >
                      <Avatar sub={{ presetId: p.id, name: p.name }} size="lg" />
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
              </SettingsField>
            </>
          ),
        },
        { id: 'cost', ...copy.cost, valid: priced, content: cost },
      ]}
    />
  );
};
