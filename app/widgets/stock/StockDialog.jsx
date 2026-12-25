import { useState } from 'react';
import { GraphUpArrow } from '../../icons';
import { Input } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SegmentedDateTime } from '../../components/ui/SegmentedDateTime';
import { SettingsField } from '../../components/ui/SettingsSection';
import { StepDialog } from '../../components/ui/StepDialog';
import { formatMoney, moneySign } from '../../data/currencies';
import { STOCK_COPY } from './copy';
import { canOwn, currencyOf, MAX_WATCHED, todayISO } from './portfolio';
import { StockSearch } from './StockSearch';
import { displaySymbol } from './utils';

const copy = STOCK_COPY.dialog;

/** Units, price and date of one buy, and whether they make sense together. */
function useBuy(lot) {
  const [units, setUnits] = useState(lot ? String(lot.units) : '');
  const [price, setPrice] = useState(lot ? String(lot.price) : '');
  const [date, setDate] = useState(lot?.date ?? todayISO());
  const u = Number(units);
  const p = Number(price);
  const empty = units === '' && price === '';
  const future = date > todayISO();
  const filled = units !== '' && price !== '' && u > 0 && p >= 0;
  return {
    units, setUnits, price, setPrice, date, setDate, empty, filled, future,
    cost: filled ? u * p : null,
    value: filled && !future ? { units: u, price: p, date } : null,
    touched: lot
      ? units !== String(lot.units) || price !== String(lot.price) || date !== lot.date
      : !empty,
  };
}

const num = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 4 });

function BuyFields({ buy, symbol, half }) {
  const currency = currencyOf(symbol);
  const sum = buy.cost != null;
  let line = half;
  if (buy.future) line = copy.future;
  else if (sum) line = copy.times(num(buy.units), formatMoney(Number(buy.price), currency));
  return (
    <>
      <div className="stk-buy__pair">
        <SettingsField label={copy.units}>
          <Input
            pill
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={buy.units}
            onChange={(e) => buy.setUnits(e.target.value)}
            placeholder="0"
            aria-label={copy.units}
          />
        </SettingsField>
        <SettingsField label={copy.price}>
          <Input
            pill
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            prefix={moneySign(currency)}
            gap="6px"
            value={buy.price}
            onChange={(e) => buy.setPrice(e.target.value)}
            placeholder="0.00"
            aria-label={copy.price}
          />
        </SettingsField>
      </div>
      <SettingsField label={copy.date}>
        <SegmentedDateTime mode="date" past date={buy.date} onDateChange={buy.setDate} ariaLabel={copy.date} />
      </SettingsField>
      <div className="stk-buy__cost">
        <span className="stk-buy__cost-text">
          <span className="w-label">{copy.cost}</span>
          <span className="w-caption" role="status" data-tone={buy.future ? 'danger' : undefined}>{line}</span>
        </span>
        <span className="stk-buy__sum" data-empty={!sum || undefined}>{formatMoney(buy.cost ?? 0, currency)}</span>
      </div>
    </>
  );
}

const ICON = <GraphUpArrow size={15} />;

/**
 * StockDialog: the one place to follow a stock and to say what you own of it.
 *
 * Without `symbol` it starts with the search, and a buy is an optional second
 * step. With `symbol` the stock is known and there is only the buy: a new one,
 * or `lot` to change.
 *
 * Props:
 *   book    - from useStockBook
 *   symbol  - the stock, when it is known
 *   lot     - { index, units, price, date } to edit
 *   onClose - () => void
 */
export function StockDialog({ book, symbol, lot, onClose }) {
  const buy = useBuy(lot);
  const [picked, setPicked] = useState(null);
  const [swap, setSwap] = useState(null);

  if (symbol) {
    const name = book.names[symbol];
    const words = lot ? copy.edit : copy.buy;
    return (
      <StepDialog
        icon={ICON}
        title={words.title}
        subtitle={[displaySymbol(symbol), name].filter(Boolean).join(' · ')}
        submit={words.submit}
        valid={!!buy.value}
        dirty={buy.touched}
        onClose={onClose}
        onSubmit={() => {
          if (lot) book.editLot(symbol, lot.index, buy.value);
          else book.addLot(symbol, buy.value);
          onClose();
        }}
      >
        <BuyFields buy={buy} symbol={symbol} half={copy.halfBuy} />
      </StepDialog>
    );
  }

  const sym = picked?.symbol;
  const ownable = !!sym && canOwn(sym);
  const watched = !!sym && book.symbols.includes(sym);
  const full = !!sym && !watched && book.symbols.length >= MAX_WATCHED;
  const lotReady = ownable ? buy.value : null;
  const half = ownable && !buy.empty && !buy.value;
  const canWatch = !!sym && !watched && (!full || !!swap);

  let hint = copy.find.hint;
  if (full && !swap && !lotReady) hint = copy.picked.full;
  else if (watched) hint = ownable ? copy.picked.watched : copy.picked.index;
  else if (sym && !ownable) hint = copy.picked.index;

  const save = () => {
    if (canWatch) book.watch(sym, swap);
    if (lotReady) book.addLot(sym, lotReady);
    if (ownable) book.saveNames({ [sym]: picked.name });
    onClose();
  };

  return (
    <StepDialog
      icon={ICON}
      title={copy.title}
      submit={copy.submit}
      anytime
      valid={!half && (canWatch || !!lotReady)}
      dirty={!buy.empty}
      onClose={onClose}
      onSubmit={save}
      steps={[
        {
          id: 'find',
          label: copy.find.label,
          hint,
          valid: ownable,
          content: (
            <StockSearch
              picked={picked}
              onPick={(row) => {
                setPicked(row);
                setSwap(null);
              }}
              watched={book.symbols}
            >
              {full ? (
                <div className="stk-find__swap">
                  <span className="w-label">{copy.picked.swap}</span>
                  <SegmentedControl
                    inline
                    size="sm"
                    ariaLabel={copy.picked.swap}
                    options={book.symbols.map((s) => ({ value: s, label: displaySymbol(s) }))}
                    value={swap}
                    onChange={setSwap}
                  />
                </div>
              ) : null}
            </StockSearch>
          ),
        },
        {
          id: 'own',
          label: copy.own.label,
          hint: copy.own.hint,
          content: sym ? (
            <>
              <div className="stk-buy__stock">
                <span className="stk-find__symbol">{displaySymbol(sym)}</span>
                <span className="stk-find__name">{picked.name}</span>
                <span className="stk-find__market">{picked.market}</span>
              </div>
              <BuyFields buy={buy} symbol={sym} half={buy.empty ? copy.halfBuy : copy.half} />
            </>
          ) : null,
        },
      ]}
    />
  );
}
