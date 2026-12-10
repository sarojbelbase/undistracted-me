import { useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { CreditCard2FrontFill, PlusLg } from '../../icons';
import { useWidgetSize } from '../WidgetSizeContext';
import { GlanceTile } from '../../components/ui/GlanceTile';
import { BaseWidget } from '../BaseWidget';
import { BaseSettingsModal } from '../BaseSettingsModal';
import { Divider } from '../../components/ui/Divider';
import { IconButton } from '../../components/ui/IconButton';
import { ExpandButton } from '../../components/ui/ExpandButton';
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
    return <span className="sub-when sub-when--far">Paused</span>;
  }
  const tone = chipTone(row.daysAway);
  return <span className={`sub-when sub-when--${tone}`}>{formatIn(row.daysAway)}</span>;
};

export const Widget = ({ id, onRemove }) => {
  const { items, hydrated } = useSubscriptions();
  const prefs = getPrefs();
  const { tier } = useWidgetSize();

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
  const maxRows = { xs: 1, s: 1, m: MAX_ROWS, l: MAX_ROWS * 2, xl: MAX_ROWS * 3 }[tier] ?? MAX_ROWS;
  const visible = rows.slice(0, maxRows);
  const extra = rows.length - visible.length;
  const next = rows.find((r) => !r.paused);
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
      icon={<CreditCard2FrontFill size={14} />}
      title="Subscriptions"
      actions={[
        <ExpandButton key="open" label="Open Subscriptions" onClick={() => setExpanded(true)} />,
        <IconButton key="add" label="Add subscription" size="sm" accent onClick={openAdd}>
          <PlusLg size={14} />
        </IconButton>,
      ]}
    />
  );

  const empty = (
    <EmptyState
      fill
      size="sm"
      icon={<CreditCard2FrontFill size={18} />}
      title={EMPTY_STATES.subscriptions.widget.title}
      text={EMPTY_STATES.subscriptions.widget.text}
    />
  );

  const compact = tier === 'xs' || tier === 's';
  const glance = tier === 'xs' && next ? (
    <GlanceTile
      value={next.daysAway <= 0 ? 'Today' : next.daysAway}
      label={next.daysAway > 0 ? (next.daysAway === 1 ? 'day' : 'days') : undefined}
      sub={`${next.name} · ${fmtMoney(next.amount, next.currency)}`}
      onClick={() => setExpanded(true)}
      ariaLabel="Open Subscriptions"
    />
  ) : null;

  const body = hydrated ? (
    <div className="flex flex-1 flex-col">
      <ul className="sub-list" role="list">
        {visible.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              onClick={() => openEdit(row.id)}
              className={`sub-row${row.paused ? ' sub-row--paused' : ''}`}
            >
              <Avatar sub={row} />
              <span className="sub-row__main">
                <span className="sub-row__name w-row-title">{row.name}</span>
                <span className="sub-row__meta w-row-meta">
                  {fmtMoney(row.amount, row.currency)}/{CYCLE_MAP[row.cycle]?.per}
                </span>
              </span>
              <When row={row} />
            </button>
          </li>
        ))}
      </ul>
      {(showMonthlyTotal && totalLabel) || extra > 0 ? (
        <div className="sub-foot">
          <span className="sub-foot__total w-row-meta">
            {showMonthlyTotal && totalLabel ? `${totalLabel}/mo` : ''}
          </span>
          {extra > 0 ? (
            <button type="button" className="sub-foot__more w-row-meta" onClick={() => setExpanded(true)}>
              +{extra} more
            </button>
          ) : null}
        </div>
      ) : null}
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
        {!compact && header}
        {!compact && <Divider />}
        {glance ?? (showEmpty ? empty : body)}
        {!showEmpty && hydrated && <ScrollFade />}
      </div>

      {expanded && (
        <ExpandedView
          onClose={() => setExpanded(false)}
          onAdd={openAdd}
          onEdit={openEdit}
          settings={{ content: <Settings onAdd={openAdd} onEdit={openEdit} /> }}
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
