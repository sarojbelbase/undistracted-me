import { useState } from 'react';
import { GraphUpArrow } from '../../icons';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { AddDialogHeader } from '../../components/ui/AddDialogHeader';
import { SegmentedDateTime } from '../../components/ui/SegmentedDateTime';
import { displaySymbol } from './utils';

// Today in YYYY-MM-DD (local), used as the default buy date.
const todayISO = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * AddHoldingDialog: add or edit a buy lot (date, units, price) for a single
 * stock symbol. Amounts are kept "before fees": taxation, broker and DP
 * charges are intentionally excluded. The date uses the shared
 * SegmentedDateTime picker. Follows the shared AddDialogHeader + Modal pattern.
 *
 * Props:
 *   symbol  – the stock symbol the lot belongs to
 *   initial – optional existing lot { date, units, price }; switches to edit mode
 *   onSave  – (symbol, { date, units, price }) => void
 *   onClose – () => void
 */
export function AddHoldingDialog({ symbol, initial, onClose, onSave }) {
  const isEdit = !!initial;
  const [date, setDate] = useState(initial?.date ?? todayISO());
  const [units, setUnits] = useState(initial ? String(initial.units) : '');
  const [price, setPrice] = useState(initial ? String(initial.price) : '');

  const unitsNum = Number(units);
  const priceNum = Number(price);
  const valid =
    !!date &&
    Number.isFinite(unitsNum) && unitsNum > 0 &&
    Number.isFinite(priceNum) && priceNum > 0;

  const submit = () => {
    if (!valid) return;
    onSave(symbol, { date, units: unitsNum, price: priceNum });
    onClose();
  };

  const name = displaySymbol(symbol);

  return (
    <Modal
      onClose={onClose}
      className="stk-add-modal"
      ariaLabel={`${isEdit ? 'Edit' : 'Add'} holding for ${name}`}
    >
      <AddDialogHeader
        icon={<GraphUpArrow size={15} color="var(--w-accent-fg)" />}
        title={isEdit ? 'Edit holding' : 'Add holding'}
        subtitle={isEdit ? `Update this buy lot for ${name}.` : `Add a buy lot for ${name}.`}
        onClose={onClose}
      />

      <div className="stk-add__body">
        <div className="flex flex-col gap-1.5">
          <span className="w-label" style={{ color: 'var(--w-ink-3)' }}>Buy date</span>
          <SegmentedDateTime mode="date" date={date} onDateChange={setDate} />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="w-label" style={{ color: 'var(--w-ink-3)' }}>Units</span>
          <Input
            pill
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={units}
            onChange={(e) => setUnits(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing) submit(); }}
            placeholder="e.g. 10"
            aria-label="Units"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="w-label" style={{ color: 'var(--w-ink-3)' }}>Price per unit</span>
          <Input
            pill
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing) submit(); }}
            placeholder="e.g. 46700"
            aria-label="Price per unit"
          />
        </div>

        <p className="w-caption" style={{ color: 'var(--w-ink-4)' }}>
          Amounts are before fees, taxes and broker or DP charges.
        </p>
      </div>

      <div className="stk-add__footer">
        <Button variant="ghost" size="md" onClick={onClose} style={{ flex: 1 }}>
          Cancel
        </Button>
        <Button variant="primary" size="md" disabled={!valid} onClick={submit} style={{ flex: 2 }}>
          {isEdit ? 'Save changes' : 'Add holding'}
        </Button>
      </div>
    </Modal>
  );
}
