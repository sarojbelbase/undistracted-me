import { useState } from 'react';
import { GraphUpArrow } from 'react-bootstrap-icons';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { AddDialogHeader } from '../../components/ui/AddDialogHeader';
import { displaySymbol } from './utils';

// Today in YYYY-MM-DD (local), used as the default buy date.
const todayISO = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * AddHoldingDialog: the "Add holding" dialog for a single stock symbol. Adds a
 * buy lot (date, units, price) to that symbol's holdings. Amounts are kept
 * "before fees": taxation, broker and DP charges are intentionally excluded.
 * Follows the shared AddDialogHeader + Modal pattern used by Pocket/Event.
 */
export function AddHoldingDialog({ symbol, onClose, onAdd }) {
  const [date, setDate] = useState(todayISO());
  const [units, setUnits] = useState('');
  const [price, setPrice] = useState('');

  const unitsNum = Number(units);
  const priceNum = Number(price);
  const valid =
    !!date &&
    Number.isFinite(unitsNum) && unitsNum > 0 &&
    Number.isFinite(priceNum) && priceNum > 0;

  const submit = () => {
    if (!valid) return;
    onAdd(symbol, { date, units: unitsNum, price: priceNum });
    onClose();
  };

  return (
    <Modal onClose={onClose} className="stk-add-modal" ariaLabel={`Add holding for ${displaySymbol(symbol)}`}>
      <AddDialogHeader
        icon={<GraphUpArrow size={15} color="var(--w-accent-fg)" />}
        title="Add holding"
        subtitle={`Add a buy lot for ${displaySymbol(symbol)}.`}
        onClose={onClose}
      />

      <div className="stk-add__body">
        <div className="flex flex-col gap-1.5">
          <span className="w-label" style={{ color: 'var(--w-ink-3)' }}>Buy date</span>
          <Input pill type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Buy date" />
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
          Add holding
        </Button>
      </div>
    </Modal>
  );
}
