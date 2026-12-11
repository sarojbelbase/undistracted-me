import { useState, useRef, useCallback, useLayoutEffect, useEffect, useMemo } from 'react';
import { amountCap } from './faceSize';
import './face.scss';
import { WalletFill, PlusLg, CashStack, CheckCircleFill } from '../../icons';
import { useWidgetSize } from '../WidgetSizeContext';
import { BaseWidget } from '../BaseWidget';
import { useWidgetSettings } from '../useWidgetSettings';
import { useExpenses, DEFAULT_EXPENSE_SETTINGS, RANGE_CONFIG } from './useExpenses';
import { formatAmount, getCurrencySymbol } from '../../data/currencies';
import { ExpenseSettings } from './Settings';
import { ExpenseExpandedView } from './ExpandedView';
import { AddExpenseModal } from './AddExpenseModal';
import { WidgetHeader } from '../../components/ui/WidgetHeader';
import { IconButton } from '../../components/ui/IconButton';
import { ExpandButton } from '../../components/ui/ExpandButton';
import { Divider } from '../../components/ui/Divider';
import { EmptyFace } from '../tasks/EmptyFace';
import '../tasks/faces.scss';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Budget value from settings for the given time range (falls back to empty string). */
function budgetFromSettings(settings, timeRange) {
  const key = RANGE_CONFIG[timeRange]?.budgetKey ?? 'weekBudget';
  return settings[key] ?? '';
}

// ─── Dynamic font fitting ────────────────────────────────────────────────────

let _fitCanvas = null;
function fitText(text, maxWidth, maxSize, minSize) {
  if (!_fitCanvas) _fitCanvas = document.createElement('canvas');
  const ctx = _fitCanvas.getContext('2d');
  let size = maxSize;
  while (size > minSize) {
    ctx.font = `700 ${size}px "Google Sans"`;
    if (ctx.measureText(text).width <= maxWidth * 0.95) break;
    size -= 1;
  }
  return size;
}

/** Largest font size (px) at which `text` fits the element's width; refits on resize. */
function useFitSize(ref, text, max, min) {
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !text) return undefined;
    const run = () => setSize(fitText(text, el.getBoundingClientRect().width, max, min));
    run();
    const ro = new ResizeObserver(run);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, text, max, min]);
  return size;
}

// ─── Main Widget ─────────────────────────────────────────────────────────────

export const Widget = ({ id, onRemove }) => {
  const { cols, rows } = useWidgetSize();
  const glance = cols === 1 && rows === 1;
  const strip = !glance && rows === 1;
  const compact = glance || strip;
  const [settings] = useWidgetSettings(id, DEFAULT_EXPENSE_SETTINGS);

  const currency = settings.currency ?? 'USD';
  const weekStartsOn = settings.weekStartsOn ?? 'monday';
  const timeRange = settings.timeRange ?? 'week';

  const budgetValue = budgetFromSettings(settings, timeRange);
  const periodLabel = RANGE_CONFIG[timeRange]?.periodLabel ?? 'This week spending';
  const shortLabel = RANGE_CONFIG[timeRange]?.shortLabel ?? 'This week';
  const budget = budgetValue ? Number.parseFloat(budgetValue) : null;

  const {
    expenses, addExpense, deleteExpense, updateExpense,
    summary, isEmpty,
  } = useExpenses(id, currency, weekStartsOn, timeRange);

  const currencySymbol = getCurrencySymbol(currency);

  // ── State ────────────────────────────────────────────────────────────────
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [recentModalOpen, setRecentModalOpen] = useState(false);

  // Budget math
  const pct = budget && budget > 0 ? Math.round((summary.total / budget) * 100) : 0;
  const overBudget = pct > 100;
  const barWidth = Math.min(pct, 100);
  const leftAmount = budget == null ? null : budget - summary.total;

  const settingsContent = useMemo(
    () => (onClose) => <ExpenseSettings id={id} onClose={onClose} />, // NOSONAR
    [id],
  );

  const handleAdd = useCallback((exp) => {
    if (exp.id != null) updateExpense(exp.id, exp);
    else addExpense(exp);
  }, [addExpense, updateExpense]);

  const handleEdit = useCallback((exp) => {
    setEditingExpense(exp);
    setAddModalOpen(true);
  }, []);

  const closeAddModal = useCallback(() => {
    setAddModalOpen(false);
    setEditingExpense(null);
  }, []);

  // ── Dynamic amount font sizing ──────────────────────────────────────────
  const heroRef = useRef(null);
  const glanceRef = useRef(null);
  const budgetRowRef = useRef(null);
  const [budgetFontSize, setBudgetFontSize] = useState(null);
  const [leftFontSize, setLeftFontSize] = useState(null);
  const [budgetFlex, setBudgetFlex] = useState('1 1 0%');
  const [leftFlex, setLeftFlex] = useState('1 1 0%');

  const amountText = isEmpty ? formatAmount(0, currency) : formatAmount(summary.total, currency);
  const budgetText = budget == null ? '' : formatAmount(budget, currency);
  const leftText = leftAmount == null ? '' : formatAmount(leftAmount, currency);

  const amountFontSize = useFitSize(heroRef, amountText, amountCap(cols, rows), 14);
  const glanceFontSize = useFitSize(glanceRef, amountText, amountCap(1, 1), 12);

  useEffect(() => {
    const row = budgetRowRef.current;
    if (!row || !budgetText || !leftText) return;
    const rowW = row.getBoundingClientRect().width;
    // Account for padding (20px) + divider (1px) + divider margins (20px) = 41px
    const availW = rowW - 41;
    // Proportional split based on text length at reference size
    const budgetLen = budgetText.length;
    const leftLen = leftText.length;
    const totalLen = budgetLen + leftLen || 1;
    const budgetW = (budgetLen / totalLen) * availW;
    const leftW = (leftLen / totalLen) * availW;
    setBudgetFontSize(fitText(budgetText, Math.max(budgetW, 30), 13, 8));
    setLeftFontSize(fitText(leftText, Math.max(leftW, 30), 13, 8));
    // Set flex-basis so sides allocate space proportionally
    const budgetPct = Math.round((budgetLen / totalLen) * 100);
    const leftPct = 100 - budgetPct;
    setBudgetFlex(`0 1 ${budgetPct}%`);
    setLeftFlex(`0 1 ${leftPct}%`);
  }, [budgetText, leftText, cols, rows]);

  // ── Render ───────────────────────────────────────────────────────────────
  const showEmpty = isEmpty && budget == null;
  const openAdd = () => { setEditingExpense(null); setAddModalOpen(true); };
  return (
    <>
      <BaseWidget
        className="p-0 flex flex-col overflow-visible!"
        onRemove={onRemove}
        settingsContent={settingsContent}
        settingsTitle="Expense Settings"
      >
        <div className={`exp-card${strip ? ' exp-card--strip' : ''}`}>
          {showEmpty && compact && (
            <EmptyFace
              cols={cols}
              rows={rows}
              icon={<WalletFill size={18} />}
              line="No expenses yet"
              action={strip ? 'Log expense' : 'Log your first expense'}
              verb="Log"
              stripLine="No expenses"
              stripAction="Log"
              ariaLabel="Log an expense"
              onAction={openAdd}
            />
          )}
          {glance && !showEmpty && (
            <button
              type="button"
              className="exp-glance"
              aria-label="Recent expenses"
              onClick={() => setRecentModalOpen(true)}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <span ref={glanceRef} className="exp-glance__fit">
                <span
                  className="exp-card__amount"
                  style={{
                    ...(glanceFontSize ? { fontSize: glanceFontSize } : undefined),
                    ...(isEmpty ? { color: 'var(--w-ink-5)' } : undefined),
                  }}
                >
                  {amountText}
                </span>
              </span>
              <span className="exp-glance__label">{shortLabel}</span>
              {budget != null && (
                <span className="exp-glance__bar" aria-label={`${pct}% of budget`}>
                  <span
                    className="exp-glance__bar-fill"
                    style={{ width: `${barWidth}%`, background: overBudget ? 'var(--w-danger)' : 'var(--w-ink-1)' }}
                  />
                </span>
              )}
            </button>
          )}
          {!glance && !(showEmpty && strip) && (<>
          {/* ── Header: icon + title | recents + add (shared WidgetHeader) ── */}
          {!strip && (<>
          <WidgetHeader
            className="px-3 pt-2.5 pb-2"
            icon={<WalletFill size={14} />}
            title="Expenses"
            actions={[
              <ExpandButton key="recent" label="Recent expenses" onClick={() => setRecentModalOpen(true)} />,
              <IconButton
                key="add"
                label="Add expense"
                size="sm"
                accent
                onClick={openAdd}
              >
                <PlusLg size={14} />
              </IconButton>,
            ]}
          />
          <Divider />
          </>)}
          <div className="exp-card__body">
            {showEmpty ? (
              <EmptyFace
                cols={cols}
                rows={rows}
                icon={<WalletFill size={18} />}
                line="No expenses yet"
                action="Log your first expense"
                onAction={openAdd}
              />
            ) : (
              <>
            {/* ── Hero (amount + period grouped) ─────────────────────── */}
            <div ref={heroRef} className="exp-card__hero">
              <span
                className="exp-card__amount"
                style={{
                  ...(amountFontSize ? { fontSize: amountFontSize } : undefined),
                  ...(isEmpty ? { color: 'var(--w-ink-5)' } : undefined),
                }}
              >
                {amountText}
              </span>
              <span className="exp-card__period">
                {isEmpty ? 'Start tracking your expenses' : periodLabel}
              </span>
            </div>

            {/* ── Progress bar (always visible, greyed when no budget) ── */}
            <div className="exp-card__progress">
              <div
                className="exp-card__progress-track"
                style={budget === null ? { background: 'rgba(0,0,0,0.04)' } : undefined}
              >
                <div
                  className="exp-card__progress-fill"
                  style={{
                    width: budget === null ? '0%' : `${barWidth}%`,
                    background: budget === null ? 'transparent' : overBudget ? 'var(--w-danger)' : 'var(--w-ink-1)',
                  }}
                />
              </div>
              <span
                className="exp-card__progress-pct"
                style={{ color: budget === null ? 'var(--w-ink-6)' : overBudget ? 'var(--w-danger)' : undefined }}
              >
                {budget === null ? '-' : `${pct}%`}
              </span>
            </div>

            {/* ── Budget row: standard card and up ───────────────────── */}
            {!compact && <div ref={budgetRowRef} className="exp-card__budget-row">
              <div className="exp-card__budget-side" style={{ flex: budgetFlex }}>
                <span className="exp-card__budget-side-label">
                  <CashStack className="exp-card__budget-icon" />
                  Budget
                </span>
                <span
                  className="exp-card__budget-side-amount"
                  style={{
                    fontSize: budgetFontSize ?? 13,
                    ...(budget === null ? { color: 'var(--w-ink-5)' } : undefined),
                  }}
                >
                  {budget === null ? 'Not set' : budgetText}
                </span>
              </div>
              <span className="exp-card__budget-divider" />
              <div className="exp-card__budget-side" style={{ flex: leftFlex }}>
                <span className="exp-card__budget-side-label">
                  <CheckCircleFill className="exp-card__budget-icon" />
                  Left
                </span>
                <span
                  className="exp-card__budget-side-amount"
                  style={{
                    fontSize: leftFontSize ?? 13,
                    ...(overBudget ? { color: 'var(--w-danger)' } : undefined),
                    ...(budget === null ? { color: 'var(--w-ink-5)' } : undefined),
                  }}
                >
                  {budget === null ? 'Not set' : leftText}
                </span>
              </div>
            </div>}
              </>
            )}
          </div>
          </>)}
        </div>
      </BaseWidget>

      {/* ── Add Expense Modal ──────────────────────────────────────────── */}
      {addModalOpen && (
        <AddExpenseModal
          currency={currency}
          currencySymbol={currencySymbol}
          onClose={closeAddModal}
          onAdd={handleAdd}
          editing={editingExpense}
        />
      )}

      {/* ── Expense Expanded View ──────────────────────────────────────── */}
      {recentModalOpen && (
        <ExpenseExpandedView
          expenses={expenses}
          currency={currency}
          timeRange={timeRange}
          onClose={() => setRecentModalOpen(false)}
          onAdd={() => { setEditingExpense(null); setAddModalOpen(true); }}
          onEdit={handleEdit}
          onDelete={deleteExpense}
          settings={{ content: settingsContent, title: 'Expenses' }}
        />
      )}
    </>
  );
};
