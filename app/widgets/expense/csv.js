/** The expense file: "Date,Amount,Currency,Category,Note", one expense on a line. */

import { toLocalDateStr } from '../../utilities';

const HEADER = 'Date,Amount,Currency,Category,Note';

const quoted = (text) => `"${String(text ?? '').replaceAll('"', '""')}"`;

const line = ({ createdAt, amount, currency, category, note }) =>
  `${toLocalDateStr(new Date(createdAt))},${amount},${currency},${category},${quoted(note)}`;

export const toCSV = (expenses) => [HEADER, ...expenses.map(line)].join('\n');

/** Three lines that show the order of the columns. */
export function exampleCSV(currency) {
  const daysAgo = (n) => new Date().setDate(new Date().getDate() - n);
  return toCSV([
    { createdAt: daysAgo(0), amount: 12.5, currency, category: 'food', note: 'Lunch' },
    { createdAt: daysAgo(1), amount: 60, currency, category: 'groceries', note: 'Weekly shop' },
    { createdAt: daysAgo(3), amount: 4, currency, category: 'transport', note: '' },
  ]);
}

/** Split one line into columns, honoring double-quoted fields. */
export function parseLine(text) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++; } // escaped quote
        else inQuotes = false;
      } else cur += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cols.push(cur); cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

/** A plain date is that day here, not midnight in London, which can be the day before. */
function readDate(text) {
  const plain = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  return plain ? new Date(+plain[1], plain[2] - 1, +plain[3], 12).getTime() : new Date(text).getTime();
}

/**
 * Read a file. Lines that make no sense are left out.
 * @returns {{ expenses: object[], error?: 'empty' | 'columns' | 'none' }} newest first
 */
export function readCSV(text, currency) {
  const lines = text.split('\n').filter((l) => l.trim());
  if (lines.length < 2) return { expenses: [], error: 'empty' };
  const header = lines[0].toLowerCase();
  if (!header.includes('date') || !header.includes('amount')) return { expenses: [], error: 'columns' };

  const expenses = [];
  for (const l of lines.slice(1)) {
    const cols = parseLine(l).map((c) => c.trim());
    if (cols.length < 4 || !cols[0]) continue;
    const amount = Number.parseFloat(cols[1]);
    const createdAt = readDate(cols[0]);
    if (!(amount > 0) || Number.isNaN(createdAt)) continue;
    expenses.push({
      id: `exp_${createdAt}_${Math.random().toString(36).slice(2, 8)}`,
      amount,
      currency: cols[2] || currency,
      category: cols[3] || 'other',
      note: cols[4] ?? '',
      createdAt,
    });
  }
  if (!expenses.length) return { expenses, error: 'none' };
  return { expenses: expenses.sort((a, b) => b.createdAt - a.createdAt) };
}
