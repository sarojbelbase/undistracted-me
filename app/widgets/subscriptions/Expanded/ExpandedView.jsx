import { useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { CreditCard2FrontFill, PauseCircleFill, PencilFill, PlayCircleFill, PlusLg, Search, Trash3Fill } from '../../../icons';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ExpandedShell } from '../../../components/ui/expanded/ExpandedShell';
import { Input } from '../../../components/ui/Input';
import { RowActions } from '../../../components/ui/RowActions';
import { EMPTY_STATES } from '../../../constants/emptyStates';
import { CURRENCY_LIMIT, formatMoney } from '../../../data/currencies';
import { Avatar } from '../Avatar';
import { SUBSCRIPTIONS_COPY } from '../copy';
import { removeSubWithUndo } from '../removeWithUndo';
import { saveSub } from '../subscriptionsStore';
import { useSubscriptions } from '../useSubscriptions';
import { billWords, chipTone, computeRows, monthlyCost, totalsByCurrency } from '../utils';

const copy = SUBSCRIPTIONS_COPY.page;
const ROW_LIMIT = 5;

/** What it costs, one sum per currency. */
function Totals({ totals }) {
  const [all, setAll] = useState(false);
  const shown = all ? totals : totals.slice(0, CURRENCY_LIMIT);
  if (!totals.length) return <p className="w-body sub-page__quiet">{copy.nothingRuns}</p>;
  return (
    <div>
      <div className="um-sums" data-many={totals.length > 2 || undefined}>
        {shown.map((t) => (
          <section key={t.currency} className="um-sum">
            <h3 className="w-label">{totals.length === 1 ? copy.sum : copy.sumIn(t.currency)}</h3>
            <p className="um-sum__value">{formatMoney(t.month, t.currency)}</p>
            <p className="w-caption">{copy.year(formatMoney(t.year, t.currency))}</p>
          </section>
        ))}
      </div>
      {shown.length < totals.length ? (
        <Button variant="ghost" size="sm" className="sub-page__more" onClick={() => setAll(true)}>
          {copy.showCurrencies(totals.length)}
        </Button>
      ) : null}
    </div>
  );
}

function Row({ row, today, onEdit, onRemove }) {
  const money = formatMoney(row.amount, row.currency);
  const date = row.next.format(row.next.isSame(today, 'year') ? 'ddd, D MMM' : 'ddd, D MMM YYYY');
  return (
    <tr className="sub-line group" data-paused={row.paused || undefined} onClick={onEdit}>
      <th scope="row">
        <span className="sub-line__name">
          <Avatar sub={row} size="lg" />
          <Button variant="bare" type="button" data-sub={row.id}>{row.name}</Button>
        </span>
      </th>
      <td data-col="next">
        {row.paused ? null : (
          <>
            <span className="sub-line__when" data-tone={chipTone(row.daysAway)}>{billWords(row.daysAway)}</span>
            <span className="sub-line__quiet">{date}</span>
          </>
        )}
      </td>
      <td data-col="price">
        <span className="sub-line__price">
          {money} <span className="sub-line__per">{SUBSCRIPTIONS_COPY.per[row.cycle]}</span>
        </span>
        {row.cycle !== 'monthly' ? (
          <span className="sub-line__quiet">{copy.perMonth(formatMoney(Math.round(monthlyCost(row) * 100) / 100, row.currency))}</span>
        ) : null}
      </td>
      <td data-col="actions">
        <RowActions
          primary={{ label: copy.edit, icon: <PencilFill size={11} />, onClick: onEdit }}
          items={[
            {
              id: 'pause',
              label: row.paused ? copy.resume : copy.pause,
              icon: row.paused ? <PlayCircleFill size={13} /> : <PauseCircleFill size={13} />,
              onSelect: () => {
                const { next, daysAway, ...sub } = row;
                saveSub({ ...sub, paused: !row.paused });
              },
            },
            { id: 'remove', label: copy.remove, icon: <Trash3Fill size={12} />, danger: true, onSelect: onRemove },
          ]}
        />
      </td>
    </tr>
  );
}

/** Subscriptions: what they cost, and every one of them with its next bill. */
export const ExpandedView = ({ onClose, onAdd, onEdit, settings }) => {
  const { items, hydrated } = useSubscriptions();
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const [focusId, setFocusId] = useState(null);
  const searchRef = useRef(null);
  const page = useRef(null);

  const today = dayjs();
  const day = today.format('YYYY-MM-DD');
  const rows = useMemo(() => computeRows(items, dayjs(day)), [items, day]);
  const totals = useMemo(() => totalsByCurrency(items), [items]);

  const q = query.trim().toLowerCase();
  const found = q ? rows.filter((r) => r.name.toLowerCase().includes(q)) : rows;
  const shown = all || q ? found : found.slice(0, ROW_LIMIT);
  const running = shown.filter((r) => !r.paused);
  const paused = shown.filter((r) => r.paused);

  // The button is gone once everything shows: go on with the first new row.
  useEffect(() => {
    if (focusId) page.current?.querySelector(`[data-sub="${CSS.escape(focusId)}"]`)?.focus();
  }, [focusId]);

  const remove = (id) => {
    removeSubWithUndo(id);
    page.current?.focus();
  };

  const addButton = (
    <Button variant="primary" size="sm" onClick={onAdd}>
      <PlusLg size={12} aria-hidden="true" />
      {copy.add}
    </Button>
  );

  const line = (row) => (
    <Row key={row.id} row={row} today={today} onEdit={() => onEdit(row.id)} onRemove={() => remove(row.id)} />
  );

  let content = null;
  if (hydrated && !rows.length) {
    content = (
      <EmptyState
        icon={<CreditCard2FrontFill size={22} />}
        title={EMPTY_STATES.subscriptions.empty.title}
        text={EMPTY_STATES.subscriptions.empty.text}
        action={addButton}
      />
    );
  } else if (hydrated) {
    content = (
      <div className="sub-page" ref={page} tabIndex={-1}>
        <header className="sub-page__top">
          <Totals totals={totals} />
          <div className="sub-page__side">{addButton}</div>
        </header>

        {rows.length > ROW_LIMIT ? (
          <div className="sub-page__search">
            <Input
              ref={searchRef}
              pill
              type="search"
              icon={<Search size={12} />}
              gap="8px"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.search}
              aria-label={copy.search}
            />
          </div>
        ) : null}

        {found.length ? (
          <table className="sub-table">
            <thead>
              <tr>
                <th scope="col">{copy.columns.name}</th>
                <th scope="col" data-col="next">{copy.columns.next}</th>
                <th scope="col" data-col="price">{copy.columns.price}</th>
                <th scope="col" data-col="actions"><span className="um-sr-only">{copy.columns.actions}</span></th>
              </tr>
            </thead>
            {running.length ? <tbody>{running.map(line)}</tbody> : null}
            {paused.length ? (
              <tbody>
                <tr className="sub-table__group"><th scope="rowgroup" colSpan={4}>{copy.paused}</th></tr>
                {paused.map(line)}
              </tbody>
            ) : null}
          </table>
        ) : (
          <EmptyState
            icon={<Search size={18} />}
            title={EMPTY_STATES.subscriptions.search.title}
            text={EMPTY_STATES.subscriptions.search.text}
            action={<Button variant="ghost" size="sm" onClick={() => setQuery('')}>{copy.clearSearch}</Button>}
          />
        )}

        {shown.length < found.length ? (
          <Button
            variant="ghost"
            size="sm"
            className="sub-page__more"
            onClick={() => {
              setFocusId(found[ROW_LIMIT].id);
              setAll(true);
            }}
          >
            {copy.showAll(found.length)}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <ExpandedShell
      ariaLabel={copy.title}
      icon={<CreditCard2FrontFill size={14} />}
      title={copy.title}
      count={rows.length || undefined}
      onClose={onClose}
      searchRef={searchRef}
      settings={settings}
    >
      {content}
    </ExpandedShell>
  );
};
