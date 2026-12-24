import { useEffect, useMemo, useRef, useState, Suspense } from 'react';
import { GlanceTile } from '../../components/ui/GlanceTile';
import { useWidgetSize } from '../WidgetSizeContext';
import { useFitRows } from '../events/useFitRows';
import dayjs from 'dayjs';
import { CreditCard2FrontFill, PlusLg } from '../../icons';
import { BaseWidget } from '../BaseWidget';
import { Divider } from '../../components/ui/Divider';
import { IconButton } from '../../components/ui/IconButton';
import { ExpandButton } from '../../components/ui/ExpandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { WidgetHeader } from '../../components/ui/WidgetHeader';
import { useSubscriptions } from './useSubscriptions';
import { saveSub, getPrefs } from './subscriptionsStore';
import { lazyPanel } from '../lazyPanel';
import { Avatar } from './Avatar';
import { EMPTY_STATES } from '../../constants/emptyStates';
import { CYCLE_MAP, MAX_ROWS, chipTone, computeRows, currenciesInUse, fmtMoney, formatIn, nextRenewal, totalsByCurrency } from './utils';
import { Button } from '../../components/ui/Button';
import { SUBSCRIPTIONS_COPY } from './copy';
import config from './config';

const copy = SUBSCRIPTIONS_COPY.card;

const ExpandedPanel = lazyPanel(() => import('./Expanded/ExpandedView'), 'ExpandedView');
const ExpandedView = ExpandedPanel.Component;

const SettingsPanel = lazyPanel(() => import('./Settings'), 'Settings');
const Settings = SettingsPanel.Component;

const AddPanel = lazyPanel(() => import('./AddSubscription'), 'AddSubscription');
const AddSubscription = AddPanel.Component;

const When = ({ row }) => {
  if (row.paused) {
    return <span className="sub-when sub-when--far">{copy.paused}</span>;
  }
  const tone = chipTone(row.daysAway);
  return <span className={`sub-when sub-when--${tone}`}>{formatIn(row.daysAway)}</span>;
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
  const showMonthlyTotal = prefs.showMonthlyTotal !== false;

  const editing = editingId != null ? items.find((s) => s.id === editingId) : null;
  const { cols, rows: cellRows } = useWidgetSize();
  const isGlance = cols === 1 && cellRows === 1;
  const isTall = cellRows >= 3;
  const listRef = useRef(null);
  const [fitCount, setFitCount] = useState(null);
  useFitRows(listRef, rows, setFitCount, isTall);
  const visible = isTall ? rows : rows.slice(0, MAX_ROWS);
  const extra = isTall ? rows.length - (fitCount ?? rows.length) : rows.length - visible.length;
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
      title={copy.title}
      actions={[
        <ExpandButton key="open" label={copy.open} onClick={() => setExpanded(true)} preload={ExpandedPanel.preload} />,
        <IconButton key="add" label={SUBSCRIPTIONS_COPY.page.add} size="sm" accent onClick={openAdd} onPointerEnter={AddPanel.preload} onFocus={AddPanel.preload}>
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

  const body = hydrated ? (
    <div className="flex flex-1 flex-col" style={isTall ? { minHeight: 0 } : undefined}>
      <ul
        ref={listRef}
        className="sub-list"
        role="list"
        style={isTall ? { position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden' } : undefined}
      >
        {visible.map((row) => (
          <li key={row.id}>
            <Button variant="bare"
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
            </Button>
          </li>
        ))}
      </ul>
      {extra > 0 ? (
        <div className="sub-foot">
          <Button variant="bare" type="button" className="sub-foot__more w-row-meta" onClick={() => setExpanded(true)}>
            {copy.more(extra)}
          </Button>
        </div>
      ) : null}
    </div>
  ) : null;

  const dialogs = (
    <>
      {expanded && (
        <Suspense fallback={null}>
          <ExpandedView
            onClose={() => setExpanded(false)}
            onAdd={openAdd}
            onEdit={openEdit}
            settings={{ content: <Settings /> }}
          />
        </Suspense>
      )}
      {addOpen && (
        <Suspense fallback={null}>
          <AddSubscription
            initial={
              editing
                ? { ...editing, nextDate: nextRenewal(editing.startDate, editing.cycle).format('YYYY-MM-DD') }
                : undefined
            }
            currencies={currenciesInUse(items)}
            onSave={saveSub}
            onClose={closeAdd}
          />
        </Suspense>
      )}
    </>
  );

  const card = {
    preload: SettingsPanel.preload,
    className: 'flex flex-col overflow-hidden',
    settingsContent: <Settings />,
    settingsTitle: config.title,
    onRemove,
    cardStyle: { overflow: 'hidden' },
  };

  if (isGlance) {
    const next = rows[0];
    const open = { onClick: () => setExpanded(true), onPreload: ExpandedPanel.preload, ariaLabel: copy.open };
    return (
      <BaseWidget {...card}>
        {showEmpty || !next ? (
          <GlanceTile
            icon={<CreditCard2FrontFill size={18} />}
            value=""
            label={copy.tile.add}
            onClick={openAdd}
            onPreload={AddPanel.preload}
            ariaLabel={SUBSCRIPTIONS_COPY.page.add}
          />
        ) : showMonthlyTotal && totals.length ? (
          <GlanceTile
            {...open}
            value={fmtMoney(totals[0].month, totals[0].currency)}
            label={copy.tile.month}
            sub={
              totals.length === 2
                ? copy.tile.and(fmtMoney(totals[1].month, totals[1].currency))
                : totals.length > 2 ? copy.tile.others(totals.length - 1) : undefined
            }
          />
        ) : (
          <GlanceTile {...open} phrase value={next.name} label={next.paused ? copy.paused : formatIn(next.daysAway)} />
        )}
        {dialogs}
      </BaseWidget>
    );
  }

  return (
    <BaseWidget {...card}>
      <div className="flex h-full flex-col" tabIndex={0} aria-label={copy.title}>
        {header}
        <Divider />
        {showEmpty ? empty : body}
      </div>
      {dialogs}
    </BaseWidget>
  );
};
