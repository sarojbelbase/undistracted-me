import { useState, useRef, useCallback, useLayoutEffect, useEffect, useMemo, Suspense } from 'react';
import { useWidgetSize } from '../WidgetSizeContext';
import { GlanceTile } from '../../components/ui/GlanceTile';
import { WalletFill, PlusLg, CashStack, CheckCircleFill } from '../../icons';
import { BaseWidget } from '../BaseWidget';
import { useWidgetSettings } from '../useWidgetSettings';
import { useExpenses, DEFAULT_EXPENSE_SETTINGS, RANGE_CONFIG } from './useExpenses';
import { formatAmount, getCurrencySymbol } from '../../data/currencies';
import { lazyPanel } from '../lazyPanel';
import { WidgetHeader } from '../../components/ui/WidgetHeader';
import { IconButton } from '../../components/ui/IconButton';
import { ExpandButton } from '../../components/ui/ExpandButton';
import { Divider } from '../../components/ui/Divider';
import { EmptyState } from '../../components/ui/EmptyState';
import { EMPTY_STATES } from '../../constants/emptyStates';
import { Button } from '../../components/ui/Button';

const AddPanel = lazyPanel(() => import('./AddExpenseModal'), 'AddExpenseModal');
const AddExpenseModal = AddPanel.Component;

const ExpandedPanel = lazyPanel(() => import('./ExpandedView'), 'ExpenseExpandedView');
const ExpenseExpandedView = ExpandedPanel.Component;

const SettingsPanel = lazyPanel(() => import('./Settings'), 'ExpenseSettings');
const ExpenseSettings = SettingsPanel.Component;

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

// ─── Main Widget ─────────────────────────────────────────────────────────────

export const Widget = ({ id, onRemove }) => {
  const [settings] = useWidgetSettings(id, DEFAULT_EXPENSE_SETTINGS);

  const currency = settings.currency ?? 'USD';
  const weekStartsOn = settings.weekStartsOn ?? 'monday';
  const timeRange = settings.timeRange ?? 'week';

  const budgetValue = budgetFromSettings(settings, timeRange);
  const periodLabel = RANGE_CONFIG[timeRange]?.periodLabel ?? 'This week spending';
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
  const budgetRowRef = useRef(null);
  const [amountFontSize, setAmountFontSize] = useState(null);
  const [budgetFontSize, setBudgetFontSize] = useState(null);
  const [leftFontSize, setLeftFontSize] = useState(null);
  const [budgetFlex, setBudgetFlex] = useState('1 1 0%');
  const [leftFlex, setLeftFlex] = useState('1 1 0%');

  const amountText = isEmpty ? formatAmount(0, currency) : formatAmount(summary.total, currency);
  const budgetText = budget == null ? '' : formatAmount(budget, currency);
  const leftText = leftAmount == null ? '' : formatAmount(leftAmount, currency);

  useLayoutEffect(() => {
    const el = heroRef.current;
    if (!el || !amountText) return;
    setAmountFontSize(fitText(amountText, el.getBoundingClientRect().width, 36, 14));
  }, [amountText]);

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
  }, [budgetText, leftText]);

  const { cols, rows } = useWidgetSize();
  const isGlance = cols === 1 && rows === 1;

  // ── Render ───────────────────────────────────────────────────────────────
  if (isGlance) {
    // 1x1: the period total and its label. Same tokens as the card hero; the
    // amount scales with the card width and the character count.
    const cqw = Math.min(17, 100 / (amountText.length * 0.62 + 0.6));
    return (
      <>
        <BaseWidget preload={SettingsPanel.preload} className="p-0 flex flex-col overflow-hidden" onRemove={onRemove} settingsContent={settingsContent} settingsTitle="Expense Settings">
          {isEmpty && budget == null ? (
            <GlanceTile
              icon={<WalletFill size={24} />}
              value=""
              label="No expenses yet"
              sub="Tap to add one"
              ariaLabel="Add expense"
              onClick={() => { setEditingExpense(null); setAddModalOpen(true); }}
            />
          ) : (
            <Button variant="bare"
              type="button"
              className="um-glance"
              aria-label="Recent expenses"
              onClick={() => setRecentModalOpen(true)}
              onPointerEnter={ExpandedPanel.preload}
              onFocus={ExpandedPanel.preload}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <span
                className="um-glance__value"
                style={{ fontSize: `${cqw}cqw`, whiteSpace: 'nowrap', ...(isEmpty ? { color: 'var(--w-ink-5)' } : undefined) }}
              >
                {amountText}
              </span>
              <span className="um-glance__text">
                <span className="um-glance__label">{periodLabel}</span>
              </span>
            </Button>
          )}
        </BaseWidget>
        {addModalOpen && (
          <Suspense fallback={null}>
            <AddExpenseModal currency={currency} currencySymbol={currencySymbol} onClose={closeAddModal} onAdd={handleAdd} editing={editingExpense} />
          </Suspense>
        )}
        {recentModalOpen && (
          <Suspense fallback={null}>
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
          </Suspense>
        )}
      </>
    );
  }

  return (
    <>
      <BaseWidget
        preload={SettingsPanel.preload}
        className="p-0 flex flex-col overflow-visible!"
        onRemove={onRemove}
        settingsContent={settingsContent}
        settingsTitle="Expense Settings"
      >
        <div className="exp-card">
          {/* ── Header: icon + title | recents + add (shared WidgetHeader) ── */}
          <WidgetHeader
            className="px-3 pt-2.5 pb-2"
            icon={<WalletFill size={14} />}
            title="Expenses"
            actions={[
              <ExpandButton key="recent" label="Recent expenses" onClick={() => setRecentModalOpen(true)} preload={ExpandedPanel.preload} />,
              <IconButton
                key="add"
                label="Add expense"
                size="sm"
                accent
                onClick={() => { setEditingExpense(null); setAddModalOpen(true); }}
                onPointerEnter={AddPanel.preload}
                onFocus={AddPanel.preload}
              >
                <PlusLg size={14} />
              </IconButton>,
            ]}
          />
          <Divider />
          <div className="exp-card__body">
            {isEmpty && budget == null ? (
              <EmptyState
                fill
                size="sm"
                icon={<WalletFill size={18} />}
                title={EMPTY_STATES.expense.empty.title}
                text={EMPTY_STATES.expense.empty.text}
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

            {/* ── Budget row (always visible) ────────────────────────── */}
            <div ref={budgetRowRef} className="exp-card__budget-row">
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
            </div>
              </>
            )}
          </div>
        </div>
      </BaseWidget>

      {/* ── Add Expense Modal ──────────────────────────────────────────── */}
      {addModalOpen && (
        <Suspense fallback={null}>
          <AddExpenseModal
            currency={currency}
            currencySymbol={currencySymbol}
            onClose={closeAddModal}
            onAdd={handleAdd}
            editing={editingExpense}
          />
        </Suspense>
      )}

      {/* ── Expense Expanded View ──────────────────────────────────────── */}
      {recentModalOpen && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}
    </>
  );
};
