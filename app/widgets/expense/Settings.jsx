import { useState } from 'react';
import { FileEarmarkText } from '../../icons';
import { useWidgetSettings } from '../useWidgetSettings';
import { DataTransfer } from '../../components/ui/DataTransfer';
import { Input } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Select } from '../../components/ui/Select';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { DialogBody, StepDialog } from '../../components/ui/StepDialog';
import { CURRENCY_LIMIT, currencyOptions } from '../../data/currencies';
import { todayStr } from '../../utilities';
import { DEFAULT_EXPENSE_SETTINGS, RANGE_CONFIG } from './useExpenses';
import { EXPENSE_COPY as copy } from './copy';
import { exampleCSV, readCSV, toCSV } from './csv';

const EXPENSE_PREFIX = 'expense_data_';
const EXPENSES_CHANGED = 'expense_data_changed';
const MAX_ENTRIES = 500;

function readSaved(id) {
  try {
    const list = JSON.parse(localStorage.getItem(EXPENSE_PREFIX + id) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function download(csv, name) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export const ExpenseSettings = ({ id }) => {
  const [settings, updateSetting] = useWidgetSettings(id, DEFAULT_EXPENSE_SETTINGS);
  const [importError, setImportError] = useState(null);
  // What was read from a file, waiting for a yes to replace what is stored.
  const [pending, setPending] = useState(null);

  const currency = settings.currency ?? 'USD';
  const timeRange = settings.timeRange ?? 'week';
  const budgetKey = RANGE_CONFIG[timeRange]?.budgetKey ?? 'weekBudget';

  const announce = () => globalThis.dispatchEvent(new CustomEvent(EXPENSES_CHANGED, { detail: { widgetId: id } }));

  const store = (expenses) => {
    try {
      localStorage.setItem(EXPENSE_PREFIX + id, JSON.stringify(expenses));
      announce();
    } catch {
      setImportError(copy.error.full);
    }
  };

  const importFile = async (file) => {
    try {
      const { expenses, error } = readCSV(await file.text(), currency);
      setImportError(error ? copy.error[error] : null);
      if (error) return;
      const existing = readSaved(id).length;
      const kept = expenses.slice(0, MAX_ENTRIES);
      if (existing) setPending({ expenses: kept, existing, found: expenses.length });
      else store(kept);
    } catch {
      setImportError(copy.error.read);
    }
  };

  const clearAll = () => {
    localStorage.removeItem(EXPENSE_PREFIX + id);
    localStorage.removeItem('expense_migrated_' + id);
    announce();
  };

  return (
    <DialogBody>
      <SettingsRows>
        <SettingsRow label={copy.currency.label} description={copy.currency.hint}>
          <div className="exp-set__currency">
            <Select
              options={currencyOptions([currency])}
              limit={CURRENCY_LIMIT}
              value={currency}
              onChange={(c) => updateSetting('currency', c)}
              ariaLabel={copy.currency.label}
            />
          </div>
        </SettingsRow>
        <SettingsRow label={copy.period.label} description={copy.period.hint}>
          <SegmentedControl
            inline
            size="sm"
            ariaLabel={copy.period.label}
            options={copy.period.options}
            value={timeRange}
            onChange={(v) => updateSetting('timeRange', v)}
          />
        </SettingsRow>
        <SettingsRow label={copy.budget.label[timeRange] ?? copy.budget.label.week} description={copy.budget.hint}>
          <Input
            pill
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            placeholder={copy.budget.placeholder}
            value={settings[budgetKey] ?? ''}
            onChange={(e) => updateSetting(budgetKey, e.target.value)}
            aria-label={copy.budget.label[timeRange] ?? copy.budget.label.week}
            wrapperStyle={{ width: 128 }}
          />
        </SettingsRow>
      </SettingsRows>

      <DataTransfer
        importLabel={copy.data.import}
        exportLabel={copy.data.export}
        accept=".csv"
        onImport={importFile}
        onExport={() => {
          const saved = readSaved(id);
          if (saved.length) download(toCSV(saved), `expenses_${todayStr()}.csv`);
        }}
        importError={importError}
        sampleLabel={copy.data.example}
        onSample={() => download(exampleCSV(currency), 'expenses-example.csv')}
        clearLabel={copy.data.clear}
        onClear={clearAll}
      />

      {pending ? (
        <StepDialog
          icon={<FileEarmarkText size={15} />}
          title={copy.replace.title}
          subtitle={copy.replace.count(pending.existing, pending.found)}
          ariaLabel={copy.replace.aria}
          submit={copy.replace.action}
          onClose={() => setPending(null)}
          onSubmit={() => {
            store(pending.expenses);
            setPending(null);
          }}
        >
          <p className="w-body">
            {copy.replace.warning(pending.existing)}
            {pending.found > pending.expenses.length ? ` ${copy.replace.cut(pending.expenses.length)}` : null}
          </p>
        </StepDialog>
      ) : null}
    </DialogBody>
  );
};
