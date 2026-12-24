import { useId, useState } from 'react';
import { CheckLg, Search } from '../../icons';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { NoInternet } from '../../components/ui/NoInternet';
import { STOCK_COPY } from './copy';
import { POPULAR, ROWS } from './search';
import { useStockSearch } from './useStockSearch';
import { displaySymbol } from './utils';

const copy = STOCK_COPY.dialog.find;
const NOTES = { onlyNepal: copy.offline, noNepali: copy.noNepali, noForeign: copy.noForeign };

/**
 * The search field with its list: type, arrow keys, Enter. Enter on the stock
 * that is picked already goes to the form, so a second Enter adds it.
 *
 * Props:
 *   picked   - the row that is picked, or null
 *   onPick   - (row) => void
 *   watched  - symbols that are on the card
 *   children - shown under the list in place of its own line
 */
export function StockSearch({ picked, onPick, watched, children }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(null);
  const listId = useId();
  const { rows: found, waiting, more, note, retry } = useStockSearch(query);

  const typing = query.trim() !== '';
  const rows = typing ? found : POPULAR.filter((r) => !watched.includes(r.symbol)).slice(0, ROWS);
  const at = Math.max(0, rows.findIndex((r) => r.symbol === active));
  const optionId = (row) => `${listId}-${row.symbol}`;

  const onKeyDown = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && rows.length) {
      e.preventDefault();
      // The first arrow lands on the first row, which looked like the one already.
      const next = active == null || !rows.some((r) => r.symbol === active) ? (step > 0 ? 0 : rows.length - 1) : (at + step + rows.length) % rows.length;
      setActive(rows[next].symbol);
      return;
    }
    if (e.key !== 'Enter' || e.isComposing || !rows[at]) return;
    if (!typing && active == null) return;
    if (picked?.symbol === rows[at].symbol) return;
    e.preventDefault();
    onPick(rows[at]);
  };

  let list;
  if (note === 'offline' && typing) {
    list = <div className="stk-find__state"><NoInternet size="sm" fill onRetry={retry} /></div>;
  } else if (note === 'failed' && !rows.length) {
    list = (
      <div className="stk-find__state" role="alert">
        <EmptyState
          size="sm"
          fill
          title={copy.failed}
          text={copy.failedText}
          action={<Button variant="soft" size="sm" onClick={retry}>{copy.retry}</Button>}
        />
      </div>
    );
  } else if (typing && !rows.length && !waiting) {
    list = (
      <div className="stk-find__state" role="status">
        <EmptyState size="sm" fill title={copy.none(query.trim())} text={copy.noneText} />
      </div>
    );
  } else {
    list = (
      <div id={listId} role="listbox" aria-label={typing ? copy.results : copy.popular} aria-busy={waiting > 0 || undefined}>
        {rows.map((row, i) => {
          const isPicked = picked?.symbol === row.symbol;
          return (
            <Button
              key={row.symbol}
              variant="bare"
              id={optionId(row)}
              role="option"
              tabIndex={-1}
              aria-selected={isPicked}
              data-active={(typing || active != null) && i === at ? '' : undefined}
              className="stk-find__row"
              onMouseDown={(e) => e.preventDefault()} // typing goes on after a click
              onClick={() => {
                setActive(row.symbol);
                onPick(row);
              }}
            >
              <span className="stk-find__symbol">{displaySymbol(row.symbol)}</span>
              <span className="stk-find__name">{row.name}</span>
              <span className="stk-find__market">{watched.includes(row.symbol) ? copy.watched : row.market}</span>
              <span className="stk-find__check">{isPicked ? <CheckLg size={12} aria-hidden="true" /> : null}</span>
            </Button>
          );
        })}
        {Array.from({ length: waiting }, (_, i) => (
          <div key={`wait-${i}`} className="stk-find__row stk-find__row--waiting" aria-hidden="true">
            <span className="stk-find__bone" />
            <span className="stk-find__bone" style={{ width: `${62 - i * 9}%` }} />
          </div>
        ))}
      </div>
    );
  }

  const line = NOTES[note] ?? (more > 0 ? copy.more(more) : null);
  return (
    <div className="stk-find">
      <Input
        pill
        autoFocus
        icon={<Search size={13} aria-hidden="true" />}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(null);
        }}
        onKeyDown={onKeyDown}
        placeholder={copy.placeholder}
        aria-label={copy.aria}
        role="combobox"
        aria-expanded={rows.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={rows[at] && (typing || active != null) ? optionId(rows[at]) : undefined}
        autoComplete="off"
        spellCheck={false}
      />
      <div className="stk-find__list">
        {!typing ? <p className="w-label stk-find__title">{copy.popular}</p> : null}
        {list}
      </div>
      {children ?? (line ? <p className="w-caption stk-find__line" role="status">{line}</p> : null)}
    </div>
  );
}
