import { useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { ArrowRepeat, CreditCard2Front, ListUl, PlusLg } from 'react-bootstrap-icons';
import { BaseWidget } from '../BaseWidget';
import { BaseSettingsModal } from '../BaseSettingsModal';
import { Divider } from '../../components/ui/Divider';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { WidgetHeader } from '../../components/ui/WidgetHeader';
import { ScrollFade } from '../../components/ui/ScrollFade';
import { useSubscriptions } from './useSubscriptions';
import { saveSub, getPrefs } from './subscriptionsStore';
import { AddSubscription } from './AddSubscription';
import { Settings } from './Settings';
import { Avatar } from './Avatar';
import { ExpandedView } from './Expanded/ExpandedView';
import { EMPTY_STATES } from '../../constants/emptyStates';
import { CYCLE_MAP, MAX_ROWS, chipTone, computeRows, fmtMoney, formatIn, formatTotals, nextRenewal, totalsByCurrency } from './utils';

const When = ({ row }) => {
  if (row.paused) {
    return <span className="text-[13px] font-semibold text-[var(--w-ink-5)]">Paused</span>;
  }
  const tone = chipTone(row.daysAway);
  const label = formatIn(row.daysAway);
  if (tone === 'today') {
    return (
      <span
        className="rounded-full px-2.5 py-1 text-[13px] font-semibold"
        style={{ background: 'var(--w-accent)', color: 'var(--w-accent-fg)' }}
      >
        {label}
      </span>
    );
  }
  const cls = {
    soon: 'text-[var(--w-ink-2)]',
    near: 'text-[var(--w-accent)]',
    far: 'text-[var(--w-ink-4)]',
  }[tone];
  return <span className={`whitespace-nowrap text-[13px] font-semibold ${cls}`}>{label}</span>;
};

export const Widget = ({ id, onRemove }) => {
  const { items, hydrated } = useSubscriptions();
  const prefs = getPrefs();

  const [expanded, setExpanded] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [today, setToday] = useState(() => dayjs().format('YYYY-MM-DD'));

  // "in 3 days" only changes at midnight; a cheap minute poll is enough.
  useEffect(() => {
    const t = setInterval(() => setToday(dayjs().format('YYYY-MM-DD')), 60_000);
    return () => clearInterval(t);
  }, []);

  const rows = useMemo(() => computeRows(items, dayjs(today)), [items, today]);
  const totals = useMemo(() => totalsByCurrency(items), [items]);
  const totalLabel = formatTotals(totals);
  const showMonthlyTotal = prefs.showMonthlyTotal !== false;

  const editing = editingId != null ? items.find((s) => s.id === editingId) : null;
  const visible = rows.slice(0, MAX_ROWS);
  const extra = rows.length - visible.length;
  const showEmpty = hydrated && items.length === 0;

  const openAdd = () => {
    setEditingId(null);
    setAddOpen(true);
  };
  const openEdit = (sid) => {
    setEditingId(sid);
    setAddOpen(true);
  };
  const closeAdd = () => setAddOpen(false);

  const header = (
    <WidgetHeader
      className="px-3 pt-2.5 pb-2"
      icon={<CreditCard2Front size={14} />}
      title="Subscriptions"
      count={items.length || undefined}
      actions={[
        <IconButton key="open" label="Open Subscriptions" size="sm" onClick={() => setExpanded(true)}>
          <ListUl size={13} />
        </IconButton>,
        <IconButton key="add" label="Add subscription" size="sm" accent onClick={openAdd}>
          <PlusLg size={14} />
        </IconButton>,
      ]}
    />
  );

  const empty = (
    <EmptyState
      size="sm"
      icon={<CreditCard2Front size={18} />}
      title={EMPTY_STATES.subscriptions.widget.title}
      text={EMPTY_STATES.subscriptions.widget.text}
      action={
        <Button variant="soft" size="sm" onClick={openAdd}>
          Add subscription
        </Button>
      }
    />
  );

  const body = hydrated ? (
    <div className="flex flex-1 flex-col">
      {showMonthlyTotal && totalLabel && (
        <div className="px-3 pt-1 text-[13px] tabular-nums text-[var(--w-ink-4)]">
          {totalLabel}/mo
        </div>
      )}
      <ul className="px-3 py-1 divide-y divide-[var(--card-border)]" role="list">
        {visible.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              onClick={() => openEdit(row.id)}
              className={`flex w-full items-center gap-3 py-2.5 text-left ${row.paused ? 'opacity-60' : ''}`}
            >
              <Avatar sub={row} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold leading-tight text-[var(--w-ink-1)]">
                  {row.name}
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] tabular-nums text-[var(--w-ink-4)]">
                  <ArrowRepeat size={12} aria-hidden="true" />
                  {fmtMoney(row.amount, row.currency)}/{CYCLE_MAP[row.cycle]?.per}
                </span>
              </span>
              <When row={row} />
            </button>
          </li>
        ))}
      </ul>
      {extra > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="mt-auto self-start px-3 pt-1 text-[13px] font-medium text-[var(--w-ink-4)] hover:text-[var(--w-ink-1)]"
        >
          +{extra} more
        </button>
      )}
    </div>
  ) : null;

  return (
    <BaseWidget
      className="flex flex-col overflow-hidden"
      settingsContent={<Settings onAdd={openAdd} onEdit={openEdit} />}
      settingsTitle="Subscriptions"
      modalWidth="w-96"
      onRemove={onRemove}
      cardStyle={{ overflow: 'hidden' }}
    >
      <div className="flex h-full flex-col" tabIndex={0} aria-label="Subscriptions">
        {header}
        <Divider />
        {showEmpty ? empty : body}
        {!showEmpty && hydrated && <ScrollFade />}
      </div>

      {expanded && (
        <ExpandedView
          onClose={() => setExpanded(false)}
          onAdd={openAdd}
          onEdit={openEdit}
        />
      )}

      {addOpen && (
        <AddSubscription
          initial={
            editing
              ? { ...editing, nextDate: nextRenewal(editing.startDate, editing.cycle).format('YYYY-MM-DD') }
              : undefined
          }
          defaultCurrency={items.at(-1)?.currency}
          onSave={saveSub}
          onClose={closeAdd}
        />
      )}
    </BaseWidget>
  );
};
