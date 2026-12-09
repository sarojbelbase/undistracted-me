import { useMemo, useState } from 'react';
import { GraphUpArrow, PencilFill, PlusLg, Trash3Fill } from '../../../icons';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ConfirmButton } from '../../../components/ui/ConfirmButton';
import { RowActions } from '../../../components/ui/RowActions';
import { ExpandedShell } from '../../../components/ui/expanded/ExpandedShell';
import { RailItem } from '../../../components/ui/expanded/RailItem';
import { RailFooter } from '../../../components/ui/expanded/RailFooter';
import { displaySymbol, fmtPrice, fmtSignedAmount, holdingPnl } from '../utils';
import { AddHoldingDialog } from '../AddHoldingDialog';

const pnlColor = (pnl) => (pnl > 0 ? 'var(--w-success)' : pnl < 0 ? 'var(--w-danger)' : 'var(--w-ink-4)');
const fmtPct = (pct) => `${pct > 0 ? '+' : ''}${pct.toFixed(2)}%`;
const fmtUnits = (n) => Number(n).toLocaleString('en-NP', { maximumFractionDigits: 4 });

/**
 * ExpandedView: the full holdings view for the stock widget, rendered through
 * the shared ExpandedShell (Pocket/Expense pattern). Left rail lists the
 * configured symbols; the main pane shows the selected symbol's WACC + P/L
 * summary and its individual buy lots, with "Add holding" plus edit and remove
 * on each lot.
 */
export function ExpandedView({
  symbols, holdings, chartMap, onClose, onAddHolding, onEditHolding, onRemoveHolding, settings,
}) {
  const [selected, setSelected] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState(null); // a lot, carrying its `index`

  const activeSym = symbols.includes(selected) ? selected : symbols[0] ?? null;

  // Each lot keeps its position in the stored array (`index`) so edit and
  // remove target the right one after the date sort.
  const lots = useMemo(
    () =>
      activeSym
        ? (holdings[activeSym]?.lots ?? [])
            .map((lot, index) => ({ ...lot, index }))
            .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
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
      <RailFooter />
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
      text={activeSym ? 'Add a buy lot to track your average cost.' : 'Pick a stock from Settings first.'}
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
      settings={settings}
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
              <span aria-hidden="true" />
            </div>
            {lots.map((lot) => (
              <div key={lot.index} className="stk-exp__lot-row group">
                <span className="stk-exp__lot-date">{lot.date}</span>
                <span className="stk-exp__num">{fmtUnits(lot.units)}</span>
                <span className="stk-exp__num">{fmtPrice(lot.price)}</span>
                <RowActions
                  primary={{
                    label: 'Edit holding',
                    icon: <PencilFill size={12} />,
                    onClick: () => setEditing(lot),
                  }}
                  items={[
                    {
                      content: (
                        <ConfirmButton
                          role="menuitem"
                          label="Remove holding"
                          onConfirm={() => onRemoveHolding(activeSym, lot.index)}
                          className="um-menu__item"
                          style={{ justifyContent: 'flex-start', width: '100%', gap: 8 }}
                        >
                          <span className="um-menu__icon">
                            <Trash3Fill size={14} aria-hidden="true" />
                          </span>
                          <span className="um-menu__label-text">Remove</span>
                        </ConfirmButton>
                      ),
                    },
                  ]}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {(addOpen || editing) && activeSym && (
        <AddHoldingDialog
          symbol={activeSym}
          initial={editing ?? undefined}
          onClose={() => {
            setAddOpen(false);
            setEditing(null);
          }}
          onSave={(sym, lot) => (editing ? onEditHolding(sym, editing.index, lot) : onAddHolding(sym, lot))}
        />
      )}
    </ExpandedShell>
  );
}
