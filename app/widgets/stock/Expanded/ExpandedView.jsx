import { Fragment, Suspense, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { ArrowClockwise, ChevronRight, GraphUpArrow, PencilFill, PlusLg, Trash3Fill, XLg } from '../../../icons';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { IconButton } from '../../../components/ui/IconButton';
import { NoInternet, OfflineMark } from '../../../components/ui/NoInternet';
import { RowActions } from '../../../components/ui/RowActions';
import { snackbar } from '../../../components/ui/Snackbar';
import { ExpandedShell } from '../../../components/ui/expanded/ExpandedShell';
import { EMPTY_STATES } from '../../../constants/emptyStates';
import { formatMoney } from '../../../data/currencies';
import { useAgeLabel } from '../../../hooks/useAgeLabel';
import { useOnline } from '../../../hooks/useOnline';
import { lazyPanel } from '../../lazyPanel';
import { STOCK_COPY } from '../copy';
import { buildPortfolio, canOwn, INDEX, MAX_WATCHED, todayISO } from '../portfolio';
import { usePrices } from '../usePrices';
import { buildSparklinePaths, displaySymbol, fmtPrice, priceStats } from '../utils';
import { useStockNames } from '../useStockNames';

const DialogPanel = lazyPanel(() => import('../StockDialog'), 'StockDialog');
const StockDialog = DialogPanel.Component;

const copy = STOCK_COPY.page;
const TREND = { w: 80, h: 32 };
/** Nothing to say here while nothing is owned. */
const OWNED_COLUMNS = new Set(['units', 'avg', 'value', 'gain']);

const sign = (n) => (n > 0 ? '+' : n < 0 ? '-' : '');
const dir = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat');
const signedMoney = (n, currency) => `${sign(n)}${formatMoney(Math.abs(n), currency, 2)}`;
const signedPct = (n) => `${sign(n)}${Math.abs(n).toFixed(2)}%`;
const units = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });

const Bone = ({ width = 56 }) => <span className="stk-page__bone" style={{ width }} />;

/** "+Rs 800.00  +15.38%", said with a sign and with a color. */
const Change = ({ amount, pct, currency }) => (
  <span className="stk-change" data-dir={dir(amount)}>
    <span>{signedMoney(amount, currency)}</span>
    {pct != null ? <span className="stk-change__pct">{signedPct(pct)}</span> : null}
  </span>
);

/** The last three months as a line. The numbers beside it say the rest. */
const Trend = ({ prices }) => {
  const line = useMemo(() => buildSparklinePaths(prices, TREND.w, TREND.h).line, [prices]);
  return line ? (
    <svg className="stk-trend" width={TREND.w} height={TREND.h} viewBox={`0 0 ${TREND.w} ${TREND.h}`} aria-hidden="true">
      <path d={line} />
    </svg>
  ) : null;
};

/** What one currency adds up to. With no price at all it is what was paid. */
const Total = ({ total, alone, loading }) => {
  const paidOnly = total.value == null && !loading;
  const words = paidOnly ? [copy.paid, copy.paidIn] : [copy.value, copy.valueIn];
  return (
    <section className="um-sum">
      <h3 className="w-label">{alone ? words[0] : words[1](total.currency)}</h3>
      <p className="um-sum__value">
        {paidOnly || total.value != null ? formatMoney(total.value ?? total.paid, total.currency, 2) : <Bone width={160} />}
      </p>
      {paidOnly ? <p className="w-caption">{copy.noPrice}</p> : null}
      {total.gain != null ? (
        <dl className="stk-total__facts">
          <div><dt>{copy.gain}</dt><dd><Change amount={total.gain} pct={total.gainPct} currency={total.currency} /></dd></div>
          {total.today != null ? (
            <div><dt>{copy.today}</dt><dd><Change amount={total.today} pct={total.todayPct} currency={total.currency} /></dd></div>
          ) : null}
        </dl>
      ) : null}
      {total.value != null && total.missing.length && !loading ? (
        <p className="w-caption">{copy.missing(total.missing.join(', '))}</p>
      ) : null}
    </section>
  );
};

/** The last price and how the day went. */
const Price = ({ chart, loading }) => {
  if (!chart) return loading ? <Bone /> : <span className="stk-page__none">{copy.noPrice}</span>;
  const day = priceStats(chart);
  return (
    <span className="stk-price">
      <span>{fmtPrice(chart.ltp)}</span>
      <span className="stk-change stk-change__pct" data-dir={day.dir}>{signedPct(day.pct)}</span>
    </span>
  );
};

/** One stock someone owns: its line, and its buys once it is open. */
function Position({ p, name, chart, open, onToggle, loading, actions, onAddBuy, onEditBuy, onRemoveBuy }) {
  const ticker = displaySymbol(p.symbol);
  const known = p.price != null;
  const unknown = loading ? <Bone /> : <span className="stk-page__none">-</span>;
  return (
    <Fragment>
      <tr className="stk-pos group" data-open={open || undefined} onClick={onToggle}>
        <th scope="row">
          <button type="button" className="stk-pos__name" aria-expanded={open} aria-label={copy.showBuys(ticker)}>
            <ChevronRight size={11} aria-hidden="true" />
            <span>
              <span className="stk-pos__ticker">{ticker}</span>
              <span className="stk-pos__company">{name ?? copy.buys(p.lots.length)}</span>
            </span>
          </button>
        </th>
        <td data-col="units">{units(p.units)}</td>
        <td data-col="avg">{fmtPrice(p.avgCost)}</td>
        <td data-col="price"><Price chart={known ? chart : null} loading={loading} /></td>
        <td data-col="trend">{p.prices ? <Trend prices={p.prices} /> : null}</td>
        <td data-col="value" className="stk-pos__value">{known ? formatMoney(p.value, p.currency, 2) : unknown}</td>
        <td data-col="gain">{known ? <Change amount={p.gain} pct={p.gainPct} currency={p.currency} /> : unknown}</td>
        <td data-col="actions">
          <RowActions primary={{ label: copy.addBuy, icon: <PlusLg size={12} />, onClick: onAddBuy }} items={actions} />
        </td>
      </tr>
      {open ? (
        <>
          {p.lots.map((lot) => (
            <tr key={lot.index} className="stk-buy group">
              <td className="stk-buy__date">{dayjs(lot.date).isValid() ? dayjs(lot.date).format('D MMM YYYY') : '-'}</td>
              <td data-col="units">{units(Number(lot.units))}</td>
              <td data-col="avg">{fmtPrice(lot.price)}</td>
              <td data-col="price" />
              <td data-col="trend" />
              <td data-col="value">{known ? formatMoney(Number(lot.units) * p.price, p.currency, 2) : null}</td>
              <td data-col="gain">
                {lot.gain != null ? <span className="stk-change" data-dir={dir(lot.gain)}>{signedMoney(lot.gain, p.currency)}</span> : null}
              </td>
              <td data-col="actions">
                <span className="row-actions">
                  <IconButton size="sm" label={copy.editBuy} onClick={() => onEditBuy(lot)}><PencilFill size={11} /></IconButton>
                  <IconButton size="sm" label={copy.removeBuy} onClick={() => onRemoveBuy(lot)}><Trash3Fill size={11} /></IconButton>
                </span>
              </td>
            </tr>
          ))}
          <tr className="stk-buy stk-buy--add">
            <td colSpan={8}>
              <Button variant="ghost" size="sm" onClick={onAddBuy}>
                <PlusLg size={11} aria-hidden="true" />
                {copy.addBuy}
              </Button>
            </td>
          </tr>
        </>
      ) : null}
    </Fragment>
  );
}

/** A stock on the card that is not owned: quiet, in the same columns. */
const Watched = ({ symbol, name, chart, loading, onOwn, onRemove }) => {
  const ticker = displaySymbol(symbol);
  return (
    <tr className="stk-pos stk-pos--watched group">
      <th scope="row">
        <span className="stk-pos__name">
          <span>
            <span className="stk-pos__ticker">{ticker}</span>
            <span className="stk-pos__company">{symbol === INDEX ? STOCK_COPY.settings.index : name}</span>
          </span>
        </span>
      </th>
      <td data-col="units" />
      <td data-col="avg" />
      <td data-col="price"><Price chart={chart} loading={loading} /></td>
      <td data-col="trend">{chart ? <Trend prices={chart.prices} /> : null}</td>
      <td data-col="value" />
      <td data-col="gain">
        {canOwn(symbol) ? <Button variant="ghost" size="sm" onClick={onOwn}>{copy.ownThis}</Button> : null}
      </td>
      <td data-col="actions">
        <span className="row-actions">
          <IconButton size="sm" label={copy.unwatchThis(ticker)} onClick={onRemove}><XLg size={11} /></IconButton>
        </span>
      </td>
    </tr>
  );
};

/**
 * Holdings: what is owned and what it is worth, then the stocks that are only
 * watched.
 *
 * Props:
 *   book     - from useStockBook
 *   card     - what useStocks returned, so the prices of the card are reused
 *   settings - for the shell
 */
export function ExpandedView({ book, card, onClose, settings }) {
  const { symbols, holdings, names } = book;
  const online = useOnline();
  const page = useRef(null);
  const [openRows, setOpenRows] = useState([]);
  const [dialog, setDialog] = useState(null); // { symbol?, lot? }

  const all = useMemo(() => [...new Set([...symbols, ...Object.keys(holdings)])], [symbols, holdings]);
  const { charts, at, refresh } = usePrices(all, card);
  useStockNames(all, book);
  const age = useAgeLabel(at);
  const { positions, totals, watching } = useMemo(
    () => buildPortfolio({ symbols, holdings, charts, today: todayISO() }),
    [symbols, holdings, charts],
  );

  const isLoading = (symbol) => online && charts[symbol] === undefined;
  const owns = positions.length > 0;

  const toggle = (symbol) =>
    setOpenRows((rows) => (rows.includes(symbol) ? rows.filter((s) => s !== symbol) : [...rows, symbol]));

  // What had the focus is gone after a removal: the page takes it, not nothing.
  const removed = (text, undo) => {
    snackbar(text, { action: copy.undo, onAction: undo });
    requestAnimationFrame(() => page.current?.focus());
  };

  const actionsFor = (symbol) => {
    const onCard = symbols.includes(symbol);
    const full = !onCard && symbols.length >= MAX_WATCHED;
    return [
      {
        label: onCard ? copy.unwatch : full ? copy.cardFull : copy.watch,
        icon: <GraphUpArrow size={13} aria-hidden="true" />,
        disabled: full,
        onSelect: () => (onCard ? book.unwatch(symbol) : book.watch(symbol)),
      },
      { divider: true },
      {
        label: copy.removeAll,
        icon: <Trash3Fill size={13} aria-hidden="true" />,
        danger: true,
        onSelect: () => removed(copy.removedAll(displaySymbol(symbol)), book.removeLots(symbol)),
      },
    ];
  };

  let freshness = null;
  if (!online) {
    freshness = (
      <>
        {at == null ? <span className="w-caption">{EMPTY_STATES.offline.title}</span> : null}
        <OfflineMark at={at} />
      </>
    );
  }
  else if (at != null) {
    freshness = (
      <>
        {age ? <span className="w-caption">{copy.updated(age)}</span> : null}
        <IconButton size="sm" label={copy.refresh} onClick={() => { card.refresh(); refresh(); }}>
          <ArrowClockwise size={13} />
        </IconButton>
      </>
    );
  }

  const addButton = (
    <Button
      variant="primary"
      size="sm"
      onClick={() => setDialog({})}
      onPointerEnter={DialogPanel.preload}
      onFocus={DialogPanel.preload}
    >
      <PlusLg size={12} aria-hidden="true" />
      {copy.add}
    </Button>
  );

  let content;
  if (!owns && !watching.length) {
    content = (
      <EmptyState icon={<GraphUpArrow size={22} />} title={copy.empty.title} text={copy.empty.text} action={addButton} />
    );
  } else if (!owns && !online && at == null) {
    content = <NoInternet />; // what somebody owns is known without prices
  } else {
    content = (
      <div className="stk-page" ref={page} tabIndex={-1}>
        <header className="stk-page__top">
          {owns ? (
            <div className="um-sums" data-many={totals.length > 2 || undefined}>
              {totals.map((t) => (
                <Total
                  key={t.currency}
                  total={t}
                  alone={totals.length === 1}
                  loading={positions.some((p) => p.currency === t.currency && isLoading(p.symbol))}
                />
              ))}
            </div>
          ) : (
            <p className="w-body stk-page__invite">{copy.invite}</p>
          )}
          <div className="stk-page__side">
            {addButton}
            {freshness ? <span className="stk-page__age">{freshness}</span> : null}
          </div>
        </header>

        <table className={`stk-table ${owns ? '' : 'stk-table--watched'}`}>
          <thead>
            <tr>
              {Object.entries(copy.columns).map(([col, label]) => (
                <th key={col} scope="col" data-col={col}>
                  {col === 'actions' || (!owns && OWNED_COLUMNS.has(col)) ? <span className="um-sr-only">{label}</span> : label}
                </th>
              ))}
            </tr>
          </thead>
          {owns ? (
            <tbody>
              {positions.map((p) => (
                <Position
                  key={p.symbol}
                  p={p}
                  name={names[p.symbol]}
                  chart={charts[p.symbol]}
                  open={openRows.includes(p.symbol)}
                  onToggle={() => toggle(p.symbol)}
                  loading={isLoading(p.symbol)}
                  actions={actionsFor(p.symbol)}
                  onAddBuy={() => setDialog({ symbol: p.symbol })}
                  onEditBuy={(lot) => setDialog({ symbol: p.symbol, lot })}
                  onRemoveBuy={(lot) => removed(copy.removedBuy, book.removeLots(p.symbol, lot.index))}
                />
              ))}
            </tbody>
          ) : null}
          {watching.length ? (
            <tbody>
              {owns ? (
                <tr className="stk-table__group">
                  <th scope="rowgroup" colSpan={8}>{copy.watching}</th>
                </tr>
              ) : null}
              {watching.map((s) => (
                <Watched
                  key={s}
                  symbol={s}
                  name={names[s]}
                  chart={charts[s]}
                  loading={isLoading(s)}
                  onOwn={() => setDialog({ symbol: s })}
                  onRemove={() => {
                    book.unwatch(s);
                    removed(copy.removedFromCard(displaySymbol(s)), () => book.setSymbols(symbols));
                  }}
                />
              ))}
            </tbody>
          ) : null}
        </table>
      </div>
    );
  }

  return (
    <ExpandedShell
      ariaLabel={copy.aria}
      icon={<GraphUpArrow size={16} />}
      title={copy.title}
      count={owns ? positions.length : undefined}
      onClose={onClose}
      settings={settings}
    >
      {content}
      {dialog ? (
        <Suspense fallback={null}>
          <StockDialog book={book} {...dialog} onClose={() => setDialog(null)} />
        </Suspense>
      ) : null}
    </ExpandedShell>
  );
}
