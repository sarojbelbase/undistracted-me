import { useCallback, useState } from 'react';
import { FileEarmarkText } from '../../icons';
import { useWidgetSettings } from '../useWidgetSettings';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';
import { AddDialogHeader } from '../../components/ui/AddDialogHeader';
import { Button } from '../../components/ui/Button';
import { DataTransfer } from '../../components/ui/DataTransfer';
import { SettingsField } from '../../components/ui/SettingsSection';
import { CURRENCIES } from '../../data/currencies';
import { DEFAULT_EXPENSE_SETTINGS, RANGE_CONFIG } from './useExpenses';
import { todayStr, toLocalDateStr } from '../../utilities';
import { EXPENSE_COPY as copy } from './copy';
import { DialogBody } from '../../components/ui/StepDialog';

const EXPENSE_PREFIX = 'expense_data_';
const EXPENSES_CHANGED = 'expense_data_changed';

/** Parse a single CSV line into columns, honoring double-quoted fields. */
function parseCSVLine(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } // escaped quote
        else inQuotes = false;
      } else cur += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cols.push(cur); cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

export const ExpenseSettings = ({ id, onClose }) => {
  const [settings, updateSetting] = useWidgetSettings(id, DEFAULT_EXPENSE_SETTINGS);

  const [importError, setImportError] = useState(null);
  // Parsed rows waiting for the person to confirm replacing what is stored.
  const [pendingImport, setPendingImport] = useState(null);

  const currency = settings.currency ?? 'USD';
  const timeRange = settings.timeRange ?? 'week';

  const budgetKey = RANGE_CONFIG[timeRange]?.budgetKey ?? 'weekBudget';
  const budgetValue = settings[budgetKey] ?? '';

  const setCurrency = useCallback((c) => updateSetting('currency', c), [updateSetting]);
  const setTimeRange = useCallback((v) => updateSetting('timeRange', v), [updateSetting]);
  const setBudget = useCallback((v) => {
    updateSetting(budgetKey, v);
  }, [updateSetting, budgetKey]);

  const handleExportCSV = () => {
    try {
      const raw = localStorage.getItem(EXPENSE_PREFIX + id);
      const items = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(items) || !items.length) return;
      const rows = items.map((e) => {
        const d = toLocalDateStr(new Date(e.createdAt));
        const n = (e.note ?? '').replaceAll('"', '""');
        return `${d},${e.amount},${e.currency},${e.category},"${n}"`;
      });
      const csv = ['Date,Amount,Currency,Category,Note', ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `expenses_${todayStr()}.csv`;
      a.click(); URL.revokeObjectURL(url);
    } catch { /* ignore */ }
  };

  const applyImport = (entries) => {
    localStorage.setItem(EXPENSE_PREFIX + id, JSON.stringify(entries));
    // Dispatch event instead of reloading: useExpenses will pick it up
    try { globalThis.dispatchEvent(new CustomEvent(EXPENSES_CHANGED, { detail: { widgetId: id } })); } catch { /* ignore */ }
  };

  const handleImportCSV = (file) => {
    if (!file) return;
    file.text().then((text) => {
      try {
        const lines = text.split('\n').filter(l => l.trim());
        if (lines.length < 2) {
          setImportError(copy.error.empty);
          return;
        }
        const header = lines[0].toLowerCase();
        if (!header.includes('date') || !header.includes('amount')) {
          setImportError(copy.error.columns);
          return;
        }
        const newEntries = [];
        for (let i = 1; i < lines.length; i++) {
          const cols = parseCSVLine(lines[i]);
          if (cols.length < 4) continue;
          const dateStr = cols[0]?.trim();
          const amount = Number.parseFloat(cols[1]?.trim());
          const currencyCode = cols[2]?.trim() || currency;
          const category = cols[3]?.trim() || 'other';
          const note = (cols[4] || '').trim();
          if (!dateStr || Number.isNaN(amount) || amount <= 0) continue;
          const createdAt = new Date(dateStr).getTime();
          if (Number.isNaN(createdAt)) continue;
          newEntries.push({
            id: `exp_${createdAt}_${Math.random().toString(36).slice(2, 8)}`,
            amount, currency: currencyCode, category, note, createdAt,
          });
        }
        if (newEntries.length > 0) {
          setImportError(null);
          let existing = 0;
          try {
            const cur = JSON.parse(localStorage.getItem(EXPENSE_PREFIX + id) || '[]');
            existing = Array.isArray(cur) ? cur.length : 0;
          } catch { /* ignore */ }
          const entries = newEntries.slice(0, 500);
          if (existing === 0) applyImport(entries);
          else setPendingImport({ entries, existing, found: newEntries.length });
        } else {
          setImportError(copy.error.none);
        }
      } catch {
        setImportError(copy.error.read);
      }
    }).catch(() => {
      setImportError(copy.error.read);
    });
  };

  // Dummy month-wise CSV for testing
  const handleSampleCSV = () => {
    const now = new Date();
    const cur = currency;
    const rows = ['Date,Amount,Currency,Category,Note'];
    const cats = ['food', 'groceries', 'transport', 'bills', 'entertainment', 'shopping', 'health', 'other'];
    for (let m = 5; m >= 0; m--) {
      const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      for (let day = 1; day <= daysInMonth; day += Math.max(1, Math.floor(Math.random() * 5) + 1)) {
        const dd = new Date(d.getFullYear(), d.getMonth(), day);
        const dateStr = toLocalDateStr(dd);
        const cat = cats[Math.floor(Math.random() * cats.length)];
        const amt = (Math.random() * 2000 + 50).toFixed(2);
        const notes = ['', 'Lunch', 'Groceries run', 'Bus fare', 'Netflix', 'Coffee', 'Snacks', ''];
        const note = notes[Math.floor(Math.random() * notes.length)];
        rows.push(`${dateStr},${amt},${cur},${cat},"${note}"`);
      }
    }
    const csv = rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `sample_expenses_${cur}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  const handleClearAll = () => {
    try {
      localStorage.removeItem(EXPENSE_PREFIX + id);
      localStorage.removeItem('expense_migrated_' + id);
      try { globalThis.dispatchEvent(new CustomEvent(EXPENSES_CHANGED, { detail: { widgetId: id } })); } catch { /* ignore */ }
    }
    catch { /* ignore */ }
  };

  return (
    <DialogBody>

      {/* ── Currency ──────────────────────────────────────────────────── */}
      <SettingsField label={copy.currency.label}>
        <Select
          value={currency}
          onChange={setCurrency}
          ariaLabel={copy.currency.label}
          options={CURRENCIES.map((c) => ({
            value: c.code,
            label: `${c.name} (${c.symbol} ${c.code})`,
          }))}
        />
      </SettingsField>

      {/* ── Time Range ────────────────────────────────────────────────── */}
      <SegmentedControl
        label={copy.period.label}
        options={copy.period.options}
        value={timeRange}
        onChange={setTimeRange}
      />

      {/* ── Budget ────────────────────────────────────────────────────── */}
      <SettingsField label={copy.budget.label[timeRange] ?? copy.budget.label.week}>
        <Input pill
          type="number"
          min="0"
          step="0.01"
          placeholder={copy.budget.placeholder}
          value={budgetValue}
          onChange={(e) => setBudget(e.target.value)}
          wrapperStyle={{ height: 36 }}
        />
      </SettingsField>

      {/* ── Import and export ────────────────────────────────────────── */}
      <DataTransfer
        importLabel={copy.data.import}
        exportLabel={copy.data.export}
        accept=".csv"
        onImport={handleImportCSV}
        onExport={handleExportCSV}
        importError={importError}
        note={copy.data.note}
        sampleLabel={copy.data.example}
        onSample={handleSampleCSV}
        clearLabel={copy.data.clear}
        onClear={handleClearAll}
      />

      {pendingImport && (
        <Modal onClose={() => setPendingImport(null)} ariaLabel={copy.replace.aria}>
          <AddDialogHeader
            icon={<FileEarmarkText size={15} color="var(--w-accent-fg)" />}
            title={copy.replace.title}
            subtitle={copy.replace.count(pendingImport.existing, pendingImport.found)}
            onClose={() => setPendingImport(null)}
          />
          <div className="flex flex-col gap-3 p-4">
            <p className="w-caption" style={{ color: 'var(--w-ink-3)' }}>
              {copy.replace.warning(pendingImport.existing)}
              {pendingImport.found > pendingImport.entries.length && ` ${copy.replace.cut(pendingImport.entries.length)}`}
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" size="md" className="flex-1" onClick={() => setPendingImport(null)}>
                {copy.replace.cancel}
              </Button>
              <Button
                variant="primary"
                size="md"
                className="flex-1"
                onClick={() => { applyImport(pendingImport.entries); setPendingImport(null); }}
              >
                {copy.replace.action}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </DialogBody>
  );
};
