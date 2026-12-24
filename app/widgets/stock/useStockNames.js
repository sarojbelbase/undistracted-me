import { useEffect } from 'react';
import { useOnline } from '../../hooks/useOnline';
import { INDEX } from './portfolio';
import { fetchCompanies, intlTicker, isIntlSymbol, searchInternational } from './utils';

const nameOf = async (symbol, companies) => {
  if (!isIntlSymbol(symbol)) return (await companies)?.find((c) => c.symbol === symbol)?.name;
  const ticker = intlTicker(symbol);
  const quotes = await searchInternational(ticker).catch(() => []);
  return quotes.find((q) => q.symbol === ticker)?.name;
};

/** Stocks picked before names were kept get theirs when a list first shows them. */
export function useStockNames(symbols, { names, saveNames }) {
  const online = useOnline();
  const key = symbols.filter((s) => s !== INDEX && !names[s]).join('|');

  useEffect(() => {
    if (!online || !key) return;
    let gone = false;
    const wanted = key.split('|');
    const companies = wanted.some((s) => !isIntlSymbol(s)) ? fetchCompanies().catch(() => null) : null;
    Promise.all(wanted.map((s) => nameOf(s, companies))).then((found) => {
      const known = wanted.map((s, i) => [s, found[i]]).filter(([, name]) => name);
      if (!gone && known.length) saveNames(Object.fromEntries(known));
    });
    return () => { gone = true; };
  }, [online]); // eslint-disable-line react-hooks/exhaustive-deps
}
