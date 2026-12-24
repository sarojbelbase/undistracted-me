import { useMemo } from 'react';
import { WIDGET_SETTINGS_DEFAULTS } from '../../constants/defaults.js';
import { useWidgetInstancesStore } from '../../store/useWidgetInstancesStore';
import { useWidgetSettings } from '../useWidgetSettings';
import { MAX_WATCHED } from './portfolio';

const DEFAULTS = WIDGET_SETTINGS_DEFAULTS.stock;
const NO_SYMBOLS = Object.freeze([]);
const NOTHING = Object.freeze({});

/**
 * The stocks of one widget and every way to change them.
 *
 *   symbols   up to three, on the card
 *   holdings  { [symbol]: { lots: [{ date, units, price }] } }
 *   names     { [symbol]: company }, kept from the search so a list can say who
 *             it is without the internet
 *
 * Every change reads what is saved at that moment, because Undo runs long after
 * the render that offered it.
 */
export function useStockBook(id) {
  const [settings, update] = useWidgetSettings(id, DEFAULTS);
  const { symbols = NO_SYMBOLS, holdings = NOTHING, names = NOTHING } = settings;

  const actions = useMemo(() => {
    const saved = () => ({ ...DEFAULTS, ...useWidgetInstancesStore.getState().widgetSettings[id] });
    const lotsOf = (symbol) => saved().holdings?.[symbol]?.lots ?? [];
    const setLots = (symbol, lots) => {
      const next = { ...saved().holdings };
      if (lots.length > 0) next[symbol] = { ...next[symbol], lots };
      else delete next[symbol];
      update('holdings', next);
    };
    return {
      setSymbols: (list) => update('symbols', list),
      /** Put a stock on the card, in place of `instead` when the card is full. */
      watch: (symbol, instead) => {
        const now = saved().symbols ?? [];
        if (now.includes(symbol)) return;
        if (now.includes(instead)) update('symbols', now.map((s) => (s === instead ? symbol : s)));
        else if (now.length < MAX_WATCHED) update('symbols', [...now, symbol]);
      },
      unwatch: (symbol) => update('symbols', (saved().symbols ?? []).filter((s) => s !== symbol)),
      addLot: (symbol, lot) => setLots(symbol, [...lotsOf(symbol), lot]),
      editLot: (symbol, index, lot) =>
        setLots(symbol, lotsOf(symbol).map((l, i) => (i === index ? { ...l, ...lot } : l))),
      /** Remove one buy, or all of them without `index`. Returns the undo. */
      removeLots: (symbol, index) => {
        const before = lotsOf(symbol);
        setLots(symbol, index == null ? [] : before.filter((_, i) => i !== index));
        return () => setLots(symbol, before);
      },
      saveNames: (found) => update('names', { ...saved().names, ...found }),
    };
  }, [id, update]);

  return { symbols, holdings, names, ...actions };
}
