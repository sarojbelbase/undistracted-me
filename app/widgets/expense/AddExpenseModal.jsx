import { useState } from 'react';
import { CashStack } from '../../icons';
import { Input } from '../../components/ui/Input';
import { SegmentedDateTime } from '../../components/ui/SegmentedDateTime';
import { SettingsField } from '../../components/ui/SettingsSection';
import { StepDialog } from '../../components/ui/StepDialog';
import { getCurrencySymbol } from '../../data/currencies';
import { toLocalDateStr, todayStr } from '../../utilities';
import { EXPENSE_COPY } from './copy';
import { DEFAULT_CATEGORIES } from './useExpenses';

const copy = EXPENSE_COPY.dialog;

/**
 * Add an expense, or change `editing`. `onAdd` gets
 * { id?, amount, category, note, date } with the date as YYYY-MM-DD.
 */
export function AddExpenseModal({ currency, onClose, onAdd, editing }) {
  const [start] = useState(() => ({
    amount: editing ? String(editing.amount) : '',
    category: editing?.category ?? 'food',
    note: editing?.note ?? '',
    date: editing ? toLocalDateStr(new Date(editing.createdAt)) : todayStr(),
  }));
  const [form, setForm] = useState(start);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const words = editing ? copy.edit : copy.add;
  const future = form.date > todayStr();

  const save = () => {
    onAdd({
      ...(editing ? { id: editing.id } : {}),
      amount: Number.parseFloat(form.amount),
      category: form.category,
      note: form.note.trim(), // an empty note takes the old one away
      date: form.date,
    });
    onClose();
  };

  return (
    <StepDialog
      icon={<CashStack size={15} />}
      title={words.title}
      subtitle={words.hint}
      submit={words.submit}
      valid={Number.parseFloat(form.amount) > 0 && !!form.date && !future}
      dirty={Object.keys(start).some((k) => form[k] !== start[k])}
      error={future ? copy.future : undefined}
      onClose={onClose}
      onSubmit={save}
    >
      <Input
        pill
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        placeholder="0.00"
        prefix={getCurrencySymbol(editing?.currency ?? currency)}
        gap="8px"
        value={form.amount}
        onChange={(e) => set({ amount: e.target.value })}
        aria-label={copy.amount}
        className="um-field-large"
        wrapperStyle={{ height: 56 }}
        style={{ fontSize: '1.375rem', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
      />
      <SettingsField label={copy.category}>
        <div className="exp-form um-picks" style={{ '--um-picks': 5 }}>
          {DEFAULT_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className="um-pick"
              title={c.description}
              aria-pressed={form.category === c.id}
              onClick={() => set({ category: c.id })}
            >
              <c.Icon size={15} aria-hidden="true" />
              <span>{c.label}</span>
            </button>
          ))}
        </div>
      </SettingsField>
      <div className="exp-form__pair">
        <SettingsField label={copy.date}>
          <SegmentedDateTime mode="date" past date={form.date} onDateChange={(date) => set({ date })} ariaLabel={copy.date} />
        </SettingsField>
        <SettingsField label={copy.note}>
          <Input
            pill
            maxLength={100}
            placeholder={copy.notePlaceholder}
            value={form.note}
            onChange={(e) => set({ note: e.target.value })}
            aria-label={copy.note}
          />
        </SettingsField>
      </div>
    </StepDialog>
  );
}
