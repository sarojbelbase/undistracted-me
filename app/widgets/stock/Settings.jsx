import { Suspense, useState } from 'react';
import { PlusLg, XLg } from '../../icons';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { IconButton } from '../../components/ui/IconButton';
import { SortableList } from '../../components/ui/SortableList';
import { DialogBody } from '../../components/ui/StepDialog';
import { lazyPanel } from '../lazyPanel';
import { STOCK_COPY } from './copy';
import { INDEX } from './portfolio';
import { useStockNames } from './useStockNames';
import { displaySymbol } from './utils';

const DialogPanel = lazyPanel(() => import('./StockDialog'), 'StockDialog');
const StockDialog = DialogPanel.Component;

const copy = STOCK_COPY.settings;

/** The stocks on the card: their order, taking one off and adding one. */
export const Settings = ({ book }) => {
  const [adding, setAdding] = useState(false);
  const { symbols, names } = book;
  useStockNames(symbols, book);
  const nameOf = (symbol) => (symbol === INDEX ? copy.index : names[symbol]);

  return (
    <DialogBody>
      {symbols.length ? (
        <div className="stk-set">
          <SortableList
            ids={symbols}
            onReorder={book.setSymbols}
            labelFor={displaySymbol}
            renderItem={(symbol, { handle }) => (
              <div className="stk-set__row">
                {handle}
                <span className="stk-find__symbol">{displaySymbol(symbol)}</span>
                <span className="stk-find__name">{nameOf(symbol)}</span>
                <IconButton size="sm" label={copy.remove(displaySymbol(symbol))} onClick={() => book.unwatch(symbol)}>
                  <XLg size={11} />
                </IconButton>
              </div>
            )}
          />
          <p className="w-caption stk-set__hint">{copy.hint}</p>
        </div>
      ) : (
        <EmptyState size="sm" title={copy.empty} />
      )}
      <Button
        variant="soft"
        onClick={() => setAdding(true)}
        onPointerEnter={DialogPanel.preload}
        onFocus={DialogPanel.preload}
      >
        <PlusLg size={12} aria-hidden="true" />
        {copy.add}
      </Button>
      {adding ? (
        <Suspense fallback={null}>
          <StockDialog book={book} onClose={() => setAdding(false)} />
        </Suspense>
      ) : null}
    </DialogBody>
  );
};
