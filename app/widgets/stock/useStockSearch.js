import { useEffect, useMemo, useState } from 'react';
import { useOnline } from '../../hooks/useOnline';
import { fetchCompanies, searchInternational } from './utils';
import { findCompanies, mergeResults, toRows } from './search';

const WAIT_MS = 300;
const NONE = Object.freeze([]);

// The Nepali list is the same all day: one request for every time the dialog opens.
let companies = null;

/**
 * One search over the Nepali market and the international ones.
 *
 * @returns {{ rows, waiting, more, note, retry }}  `note` says what is missing:
 *   'offline' | 'failed' (nothing to search in), 'onlyNepal' (offline with the list
 *   at hand), 'noNepali' | 'noForeign' (one of the two did not answer), or null
 */
export function useStockSearch(query) {
  const online = useOnline();
  const q = query.trim();
  const [nepali, setNepali] = useState(() => ({ list: companies, failed: false }));
  const [foreign, setForeign] = useState({ q: '', list: NONE, failed: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (companies || !online) return;
    let gone = false;
    fetchCompanies().then(
      (list) => {
        companies = list;
        if (!gone) setNepali({ list, failed: false });
      },
      () => { if (!gone) setNepali({ list: null, failed: true }); },
    );
    return () => { gone = true; };
  }, [online, attempt]);

  useEffect(() => {
    if (!q || !online) return;
    let gone = false;
    const timer = setTimeout(() => {
      searchInternational(q).then(
        (quotes) => { if (!gone) setForeign({ q, list: toRows(quotes), failed: false }); },
        () => { if (!gone) setForeign({ q, list: NONE, failed: true }); },
      );
    }, WAIT_MS);
    return () => { gone = true; clearTimeout(timer); };
  }, [q, online, attempt]);

  return useMemo(() => {
    const answered = foreign.q === q;
    const waitingNepali = online && !nepali.list && !nepali.failed;
    const waitingForeign = online && !answered;
    const merged = q
      ? mergeResults(
        nepali.list || nepali.failed || !online ? findCompanies(nepali.list ?? NONE, q) : NONE,
        answered && online ? foreign.list : NONE,
        waitingForeign || waitingNepali,
      )
      : { rows: NONE, waiting: 0, more: 0 };
    let note = null;
    if (!online) note = nepali.list ? 'onlyNepal' : 'offline';
    else if (q && nepali.failed && answered && foreign.failed) note = 'failed';
    else if (q && nepali.failed) note = 'noNepali';
    else if (q && answered && foreign.failed) note = 'noForeign';
    return {
      ...merged,
      note,
      retry: () => {
        setNepali((was) => ({ ...was, failed: false }));
        setForeign({ q: '', list: NONE, failed: false });
        setAttempt((n) => n + 1);
      },
    };
  }, [q, online, nepali, foreign]);
}
