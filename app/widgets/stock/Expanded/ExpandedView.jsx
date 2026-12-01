import { useMemo, useState } from 'react';
import { GraphUpArrow, PlusLg } from 'react-bootstrap-icons';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ExpandedShell } from '../../../components/ui/expanded/ExpandedShell';
import { RailItem } from '../../../components/ui/expanded/RailItem';
import { displaySymbol, fmtPrice, fmtSignedAmount, holdingPnl } from '../utils';
import { AddHoldingDialog } from '../AddHoldingDialog';

const pnlColor = (pnl) => (pnl > 0 ? 'var(--w-success)' : pnl < 0 ? 'var(--w-danger)' : 'var(--w-ink-4)');
const fmtPct = (pct) => `${pct > 0 ? '+' : ''}${pct.toFixed(2)}%`;
const fmtUnits = (n) => Number(n).toLocaleString('en-NP', { maximumFractionDigits: 4 });

/**
 * ExpandedView: the full holdings view for the stock widget, rendered through
 * the shared ExpandedShell (Pocket/Expense pattern). Left rail lists the
 * configured symbols; the main pane shows the selected symbol's WACC + P/L
 * summary and its individual buy lots, with an "Add holding" action.
 */
export function ExpandedView({ symbols, holdings, chartMap, onClose, onAddHolding }) {
  const [selected, setSelected] = useState(null);
  const [addOpen, setAddOpen] = useState(false);

  const activeSym = symbols.includes(selected) ? selected : symbols[0] ?? null;

  const lots = useMemo(
    () =>
      activeSym
        ? [...(holdings[activeSym]?.lots ?? [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
        : [],
    [activeSym, holdings],
  );

  const chart = activeSym ? chartMap[activeSym] ?? null : null;
  const pnl = holdingPnl(lots, chart?.ltp);

  const title = activeSym ? displaySymbol(activeSym) : 'Holdings';
  const countText = `${lots.length} lot${lots.length === 1 ? '' : 's'}`;

  const rail = (
    <nav className="pocket-rail" aria-label="Watchlist">
      {symbols.map((sym) => (
        <RailItem
          key={sym}
          active={sym === activeSym}
          onClick={() => setSelected(sym)}
          label={displaySymbol(sym)}
          count={(holdings[sym]?.lots ?? []).length}
        />
      ))}
    </nav>
  );

  const toolbar = (
    <div className="pocket-toolbar">
      <div className="pocket-toolbar__row">
        <h2 className="pocket-toolbar__heading">{title}</h2>
        <span className="w-caption" style={{ color: 'var(--w-ink-4)' }}>{countText}</span>
        <div className="pocket-toolbar__group">
          <Button variant="secondary" size="sm" onClick={() => setAddOpen(true)} disabled={!activeSym}>
            <PlusLg size={13} />
            Add holding
          </Button>
        </div>
      </div>
    </div>
  );

  const renderEmpty = () => (
    <EmptyState
      icon={<GraphUpArrow size={22} />}
      title={activeSym ? `No holdings for ${displaySymbol(activeSym)}.` : 'No symbols.'}
      text={activeSym ? 'Add a buy lot to start tracking your average cost and profit or loss.' : 'Pick a stock from Settings first.'}
      action={
        activeSym ? (
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
            Add holding
          </Button>
        ) : null
      }
    />
  );

  return (
    <ExpandedShell
      ariaLabel="Stock holdings"
      icon={<GraphUpArrow size={16} />}
      title="Holdings"
      count={Object.keys(holdings).reduce((n, sym) => n + (holdings[sym]?.lots?.length ?? 0), 0)}
      onClose={onClose}
      libraryLabel="Watchlist"
      rail={rail}
      toolbar={toolbar}
    >
      {!activeSym || lots.length === 0 ? (
        renderEmpty()
      ) : (
        <div className="stk-exp__inner">
          <div className="stk-exp__summary">
            <div className="stk-exp__stat">
              <span className="stk-exp__stat-label">Units</span>
              <span className="stk-exp__stat-value">{fmtUnits(pnl.totalUnits)}</span>
            </div>
            <div className="stk-exp__stat">
              <span className="stk-exp__stat-label">Avg cost</span>
              <span className="stk-exp__stat-value">{fmtPrice(pnl.avgCost)}</span>
            </div>
            <div className="stk-exp__stat">
              <span className="stk-exp__stat-label">LTP</span>
              <span className="stk-exp__stat-value">{fmtPrice(chart?.ltp)}</span>
            </div>
            <div className="stk-exp__stat">
              <span className="stk-exp__stat-label">Market value</span>
              <span className="stk-exp__stat-value">{fmtPrice(pnl.marketValue)}</span>
            </div>
            <div className="stk-exp__stat">
              <span className="stk-exp__stat-label">Unrealized P/L</span>
              <span className="stk-exp__stat-value" style={{ color: pnlColor(pnl.pnl) }}>
                {fmtSignedAmount(pnl.pnl)} ({fmtPct(pnl.pnlPct)})
              </span>
            </div>
          </div>

          <div className="stk-exp__lots">
            <div className="stk-exp__lots-head">
              <span>Date</span>
              <span className="stk-exp__num">Units</span>
              <span className="stk-exp__num">Price</span>
            </div>
            {lots.map((lot, i) => (
              <div key={`${lot.date}-${i}`} className="stk-exp__lot-row">
                <span className="stk-exp__lot-date">{lot.date}</span>
                <span className="stk-exp__num">{fmtUnits(lot.units)}</span>
                <span className="stk-exp__num">{fmtPrice(lot.price)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {addOpen && activeSym && (
        <AddHoldingDialog symbol={activeSym} onClose={() => setAddOpen(false)} onAdd={onAddHolding} />
      )}
    </ExpandedShell>
  );
}
