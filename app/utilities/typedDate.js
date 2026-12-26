/**
 * Reads a date and a time from words: "Dec 12th 5am", "Jan 31st 4.45",
 * "tomorrow at 17:00", "next Friday", "in 3 days", "10 Poush".
 *
 * readTyped(text) is for a field that asks for a date: every short way to write one
 * counts. readTitle(text) finds one in the name of something ("Dinner with Maya Fri
 * 7pm") and is careful: words that mean something else more often than not ("sun
 * cream", "call Tom", "top 5") only count next to a time or after "on" or "by".
 *
 * Both answer null or
 *   { date, time, endDate, endTime, dated, spans, words }
 *     date, endDate  'YYYY-MM-DD'; time, endTime  'HH:MM'; '' when not said
 *     spans          [[from, to], ...] of what was read, in order
 *     words          that text, to name it
 *     dated          a day was said: without one `date` is today or tomorrow
 *
 * What is not said:
 *   no year      the next one to come; with `past` the last one that was
 *   no am or pm  as written on a 24-hour clock; on a 12-hour one 7 to 11 is the
 *                morning and 12 to 6 the afternoon. "04:45" is always as written.
 *   no date      today, or tomorrow when that time is over
 */
import { adToBs, bsToAd } from './nepaliDate';
import { toLocalDateStr } from './date';

// ── Words ────────────────────────────────────────────────────────────────────

const MONTHS = ['jan(?:uary)?', 'feb(?:ruary)?', 'mar(?:ch)?', 'apr(?:il)?', 'may', 'june?', 'july?', 'aug(?:ust)?', 'sept?(?:ember)?', 'oct(?:ober)?', 'nov(?:ember)?', 'dec(?:ember)?'];
const DAYS = ['sun(?:day)?', 'mon(?:day)?', 'tue(?:s(?:day)?)?', 'wed(?:nesday)?', 'thu(?:r(?:s(?:day)?)?)?', 'fri(?:day)?', 'sat(?:urday)?'];
const NEPALI_MONTHS = [
  'baish?akh|बैशाख|वैशाख', 'jesth?a|jeth|जेठ|ज्येष्ठ', 'ash?adh|as[ao]r|असार|आषाढ', 'sh?rawan|saun|साउन|श्रावण',
  'bhadra|bhadau|भदौ|भाद्र', 'ash?win|asoj|असोज|आश्विन', 'karti[ck]|कात्तिक|कार्तिक', 'mangsh?ir|मंसिर|मङ्सिर',
  'poush|push|पुस|पुष|पौष', 'magh|माघ', 'ph?algun|fagun|फागुन|फाल्गुन', 'chaitra|chait|चैत्र|चैत',
];
const COUNT = ['an?', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const UNITS = 'min(?:ute)?s?|hours?|hrs?|days?|weeks?|months?|years?';
const PARTS = { morning: '09:00', afternoon: '12:00', evening: '19:00', night: '22:00' };

const any = (list) => `(?:${list.map((one) => `(?:${one})`).join('|')})`;
const indexOf = (list, word) => list.findIndex((one) => new RegExp(`^(?:${one})$`, 'iu').test(word));

const MONTH = any(MONTHS);
const DAY = any(DAYS);
const NEPALI = any(NEPALI_MONTHS);
const NUMBER = `(?:\\d{1,3}|${any(COUNT)})`;
const NTH = '(?:st|nd|rd|th)';
const YEAR = '(?:19|20|21)\\d\\d';

/** Whole words only. \b knows no Devanagari, and "Friday's" is not a day. */
const words = (source) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}/.:-])${source}(?![\\p{L}\\p{M}\\p{N}]|['’]\\p{L}|[/:.-]\\d)`, 'giu');

// ── Days ─────────────────────────────────────────────────────────────────────

const day = (y, m, d) => {
  const date = new Date(y, m - 1, d);
  return date.getMonth() === m - 1 && date.getDate() === d ? date : null;
};
const plus = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const midnight = (now) => plus(now, 0);

/** Same day of the month, or its last one: a month after Jan 31 is Feb 28. */
const plusMonths = (date, months) => {
  const last = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate();
  return new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), last));
};

/** The first of `make(0)`, `make(1)`, ... that is not over; with `past` the last one that has begun. */
const nearest = (make, { today, past }, tries = 9) => {
  for (let i = 0; i < tries; i += 1) {
    const date = make(past ? -i : i);
    if (date && (past ? date <= today : date >= today)) return date;
  }
  return null;
};

const inYear = (m, d, y, at) => (y ? day(Number(y), m, d) : nearest((i) => day(at.today.getFullYear() + i, m, d), at));

const nepali = (m, d, y, at) => {
  const make = (year) => {
    const ad = bsToAd(year, m, d);
    return ad && new Date(`${ad}T00:00`);
  };
  if (y) return make(Number(y));
  const year = Number(adToBs(at.today.getFullYear(), at.today.getMonth() + 1, at.today.getDate())?.split(' ')[0]);
  return year ? nearest((i) => make(year + i), at) : null;
};

/** 3/4 is April 3 or March 4: as the browser's language writes it, unless only one can be. */
const monthFirst = () => {
  const parts = new Intl.DateTimeFormat(globalThis.navigator?.language).formatToParts(new Date(2000, 0, 2));
  return parts.findIndex(({ type }) => type === 'month') < parts.findIndex(({ type }) => type === 'day');
};
const inNumbers = (a, b, y, at, dots) => {
  const [m, d] = b > 12 || (a <= 12 && !dots && (at.monthFirst ?? monthFirst())) ? [a, b] : [b, a];
  return inYear(m, d, y && (y.length === 2 ? `20${y}` : y), at);
};

const weekday = (which, word, { today, past }) => {
  const to = (indexOf(DAYS, word) - today.getDay() + 7) % 7;
  if (/last/i.test(which) || (past && !which)) return plus(today, to - 7);
  if (/this/i.test(which)) return plus(today, to);
  // The one in the week after this one, which begins on Monday.
  if (/next/i.test(which)) return plus(today, to + (to > (7 - today.getDay()) % 7 ? 0 : 7));
  return plus(today, to || 7);
};

const count = (word) => (/^\d/.test(word) ? Number(word) : Math.max(1, indexOf(COUNT, word)));
const later = (n, unit, { today, now }) => {
  const amount = count(n);
  if (/^m(?:in|$)/i.test(unit) || /^h/i.test(unit)) {
    const at = new Date(now.getTime() + amount * (/^h/i.test(unit) ? 60 : 1) * 60_000);
    return { date: midnight(at), time: clock(at.getHours(), at.getMinutes()) };
  }
  if (/^d/i.test(unit)) return plus(today, amount);
  if (/^w/i.test(unit)) return plus(today, amount * 7);
  return plusMonths(today, amount * (/^y/i.test(unit) ? 12 : 1));
};

const RELATIVE = {
  today: 0, tod: 0, आज: 0, tomorrow: 1, tom: 1, tmr: 1, tmrw: 1, भोलि: 1, पर्सि: 2, yesterday: -1, हिजो: -1,
};

/**
 * Every way to write a day: the words, and what they mean. `careful` says when they
 * count in a title: 'never', 'near' (only next to a time or after "on", "by" ...) or
 * a function of the match.
 */
const capital = (word) => (m) => /^\p{Lu}/u.test(m.groups[word]) || /\d(?:st|nd|rd|th)/i.test(m[0]);
const isWord = (name) => (m) => !/^(?:may|mar|march)$/i.test(m.groups[name]) || capital(name)(m);
const notPush = (m) => !/^push$/i.test(m.groups.month);

const DATES = [
  { as: words(`(?<y>${YEAR})[-/.](?<m>\\d{1,2})[-/.](?<d>\\d{1,2})`), read: ({ y, m, d }) => day(Number(y), Number(m), Number(d)) },
  { as: words(`(?<a>\\d{1,2})(?<sign>[-/.])(?<b>\\d{1,2})\\k<sign>(?<y>\\d{4}|\\d\\d)`), read: ({ a, b, y, sign }, at) => inNumbers(Number(a), Number(b), y, at, sign !== '/') },
  { as: words('(?<a>\\d{1,2})/(?<b>\\d{1,2})'), read: ({ a, b }, at) => inNumbers(Number(a), Number(b), '', at), careful: 'near' },
  { as: words(`(?<month>${MONTH})[.,]?\\s*(?:the\\s+)?(?<d>\\d{1,2})${NTH}?(?:,?\\s+(?<y>${YEAR}))?`), read: ({ month, d, y }, at) => inYear(indexOf(MONTHS, month) + 1, Number(d), y, at), careful: isWord('month') },
  { as: words(`(?<d>\\d{1,2})${NTH}?(?:\\s+of)?\\s*(?<month>${MONTH})\\.?(?:,?\\s+(?<y>${YEAR}))?`), read: ({ month, d, y }, at) => inYear(indexOf(MONTHS, month) + 1, Number(d), y, at), careful: isWord('month') },
  { as: words(`(?<month>${NEPALI})[.,]?\\s*(?<d>\\d{1,2})(?:\\s*(?:gate|गते))?(?:,?\\s+(?<y>20\\d\\d|2100))?`), read: ({ month, d, y }, at) => nepali(indexOf(NEPALI_MONTHS, month) + 1, Number(d), y, at), careful: notPush },
  { as: words(`(?:(?<y>20\\d\\d|2100)\\s+)?(?<d>\\d{1,2})(?:\\s*(?:gate|गते))?\\s*(?<month>${NEPALI})`), read: ({ month, d, y }, at) => nepali(indexOf(NEPALI_MONTHS, month) + 1, Number(d), y, at), careful: notPush },
  { as: words('(?:the\\s+)?day\\s+after\\s+tomorrow'), read: (_, { today }) => plus(today, 2) },
  { as: words('(?:the\\s+)?day\\s+before\\s+yesterday'), read: (_, { today }) => plus(today, -2), careful: 'never' },
  { as: words(`(?:in\\s+|\\+)(?<n>${NUMBER})\\s*(?<unit>${UNITS})`), read: ({ n, unit }, at) => later(n, unit, at) },
  { as: words(`(?<n>${NUMBER})\\s+(?<unit>${UNITS})\\s+from\\s+(?:now|today)`), read: ({ n, unit }, at) => later(n, unit, at) },
  { as: words('next\\s+week'), read: (_, { today }) => plus(today, ((8 - today.getDay()) % 7) || 7) },
  { as: words('next\\s+month'), read: (_, { today }) => new Date(today.getFullYear(), today.getMonth() + 1, 1) },
  { as: words('next\\s+year'), read: (_, { today }) => new Date(today.getFullYear() + 1, 0, 1) },
  { as: words('next\\s+weekend'), read: (_, { today }) => plus(today, 6 - ((today.getDay() + 6) % 7) + 6) },
  { as: words('this\\s+weekend'), read: (_, { today }) => (today.getDay() === 0 ? today : plus(today, 6 - today.getDay())) },
  { as: words('(?:the\\s+)?end\\s+of\\s+(?:the\\s+|this\\s+)?month'), read: (_, { today }) => new Date(today.getFullYear(), today.getMonth() + 1, 0) },
  { as: words('(?:the\\s+)?end\\s+of\\s+(?:the\\s+|this\\s+)?year'), read: (_, { today }) => new Date(today.getFullYear(), 11, 31) },
  { as: words(`(?<which>next|this|last)\\s+(?<name>${DAY})\\.?`), read: ({ which, name }, at) => weekday(which, name, at) },
  { as: words(`(?<name>${DAY})\\.?`), read: ({ name }, at) => weekday('', name, at), careful: (m) => (/day$/i.test(m.groups.name) ? true : 'near') },
  { as: words('(?<name>today|tomorrow|आज|भोलि|पर्सि)'), read: ({ name }, { today }) => plus(today, RELATIVE[name.toLowerCase()]) },
  { as: words('(?<name>tmrw?|tom|tod)'), read: ({ name }, { today }) => plus(today, RELATIVE[name.toLowerCase()]), careful: (m) => (/^tm/i.test(m[0]) ? true : 'timed') },
  { as: words('(?<name>yesterday|हिजो)'), read: (_, { today }) => plus(today, -1), careful: 'never' },
  { as: words('tonight'), read: (_, { today }) => ({ date: today, time: '20:00', loose: true }) },
  { as: words('this\\s+(?<part>morning|afternoon|evening)'), read: ({ part }, { today }) => ({ date: today, time: PARTS[part.toLowerCase()], loose: true }) },
  { as: words(`(?:the\\s+)?(?<d>\\d{1,2})${NTH}`), read: ({ d }, at) => nearest((i) => wrap(at.today, i, Number(d)), at), careful: 'near' },
];

/** The same day of a month in another year: new Date() turns month 13 into January. */
function wrap(today, months, d) {
  const first = new Date(today.getFullYear(), today.getMonth() + months, 1);
  return day(first.getFullYear(), first.getMonth() + 1, d);
}

// ── Times ────────────────────────────────────────────────────────────────────

const clock = (h, m) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

const HALF = '(?<half>[ap])(?:\\.?m\\.?)(?!\\w)';
const TIME = `(?:(?<h>\\d{1,2})(?:[:.](?<m>[0-5]\\d))?\\s*${HALF}|(?<h2>\\d{1,2})[:.](?<m2>[0-5]\\d)|(?<noon>noon|midday|midnight)|(?<h3>\\d{1,2})(?:\\s?o['’]?clock)?)`;
const only = (name) => TIME.replaceAll('(?<', `(?<${name}`).replaceAll(`(?<${name}!`, '(?<!').replaceAll(`(?<${name}=`, '(?<=');
const TIMES = new RegExp(
  `(?<![\\p{L}\\p{M}\\p{N}/.:$€£-])(?:from\\s+)?${only('s')}(?:\\s*(?:-|–|to|till?|until)\\s*${only('e')})?(?![\\p{L}\\p{M}\\p{N}%]|[/:.-]\\d)`,
  'giu',
);

/** One time of a match, or null: { h, m, half, exact } */
const partOf = (groups, name) => {
  const get = (key) => groups[`${name}${key}`];
  if (get('noon')) return { h: /night/i.test(get('noon')) ? 0 : 12, m: 0, exact: true, clear: true };
  const h = get('h') ?? get('h2') ?? get('h3');
  if (h === undefined) return null;
  const half = get('half')?.toLowerCase();
  const m = Number(get('m') ?? get('m2') ?? 0);
  return { h: Number(h), m, half, exact: h.length === 2 && (h[0] === '0' || Number(h) > 12), dotted: get('m2') !== undefined, clear: Boolean(half) };
};

const settle = ({ h, m, half, exact }, clock24) => {
  if (h > 23) return null;
  if (half) {
    if (h === 0 || h > 12) return h > 12 && half === 'p' ? { h, m } : null;
    return { h: (h % 12) + (half === 'p' ? 12 : 0), m };
  }
  if (exact || clock24 || h === 0 || h > 12) return { h, m };
  return { h: h < 7 ? h + 12 : h, m };
};
const minutes = (t) => t.h * 60 + t.m;

/** { time, endTime } of a match. "5 to 6pm" is the afternoon twice, "11 to 1pm" is not. */
const readTimes = (match, clock24) => {
  const start = partOf(match.groups, 's');
  const end = partOf(match.groups, 'e');
  if (!start) return null;
  if (end?.half && !start.half && !start.exact) {
    start.half = end.half;
    const [a, b] = [settle(start, clock24), settle(end, clock24)];
    if (a && b && minutes(a) >= minutes(b)) start.half = end.half === 'p' ? 'a' : 'p';
  }
  const from = settle(start, clock24);
  if (!from) return null;
  if (!end) return { time: clock(from.h, from.m), endTime: '' };
  let to = settle(end, clock24);
  if (!to) return null;
  if (!end.half && !end.exact && minutes(to) <= minutes(from) && to.h < 12) to = { ...to, h: to.h + 12 };
  return { time: clock(from.h, from.m), endTime: clock(to.h, to.m) };
};

/** A number alone is a time only where one is expected. */
const isBare = ({ groups, 0: text }) => groups.sh3 !== undefined && !/clock/i.test(text) && !groups.ehalf && !groups.em2 && !groups.enoon;
const isDotted = ({ groups, 0: text }) => groups.sm2 !== undefined && !groups.shalf && /^\D*\d{1,2}\./.test(text);

// ── Both together ────────────────────────────────────────────────────────────

const JOIN = /^(?:[\s,]|\b(?:at|on|from|in\s+the|the)\b|@|[-–](?=\s))*$/iu;
const LEAD_DATE = /(?<![\p{L}\p{M}\p{N}])(?:(?:due|on|by|for|until|till)\s+)+(?:the\s+)?$/iu;
const LEAD_TIME = /(?:(?<![\p{L}\p{M}\p{N}])(?:at|by|from|until|till)\s+|@\s*)$/iu;
const DAY_BEFORE = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${DAY}[.,]*\\s+$`, 'iu');
const PART_AFTER = /^\s*,?\s*(?:in\s+the\s+|at\s+)?(morning|afternoon|evening|night)(?![\p{L}\p{M}\p{N}])/iu;

const DIGITS = '०१२३४५६७८९';
/** A phrase as it stands, for a pattern. */
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const latin = (text) => text.replace(/[०-९]/g, (digit) => DIGITS.indexOf(digit));

const matches = (text, pattern) => [...text.matchAll(pattern)].map((m) => ({ m, from: m.index, to: m.index + m[0].length }));
const overlap = (a, b) => a.from < b.to && b.from < a.to;
const touching = (text, a, b) => (a.to <= b.from ? JOIN.test(text.slice(a.to, b.from)) : JOIN.test(text.slice(b.to, a.from)));

const read = (raw, { now = new Date(), clock24 = true, past = false, monthFirst: order, want = 'datetime', title = false, skip = [] } = {}) => {
  if (!raw || raw.length > 300) return null;
  const text = latin(raw);
  const at = { now, today: midnight(now), past, monthFirst: order };
  const wantsTime = want === 'datetime' || want === 'time';
  // What is to stay words is not read, and no part of it either.
  const blocked = skip.flatMap((phrase) => matches(text.toLowerCase(), words(literal(latin(phrase)))));
  const free = (one) => !blocked.some((other) => overlap(one, other));

  // Every day in the text; a longer way to read the same words wins.
  const days = [];
  if (want !== 'time' || title) {
    for (const { as, read: mean, careful = true } of DATES) {
      for (const found of matches(text, as)) {
        if (!free(found) || days.some((other) => overlap(found, other))) continue;
        const sense = title ? (typeof careful === 'function' ? careful(found.m) : careful) : true; // NOSONAR
        const value = sense && sense !== 'never' ? mean(found.m.groups ?? {}, at) : null;
        if (value) days.push({ ...found, sense, ...(value instanceof Date ? { date: value } : value) });
      }
    }
  }
  days.sort((a, b) => a.from - b.from);
  for (const one of days) {
    const before = DAY_BEFORE.exec(text.slice(0, one.from));
    if (before && !days.some((other) => other !== one && overlap({ from: before.index, to: one.from }, other) && other.to - other.from > before[0].trim().length + 1)) one.from = before.index;
  }

  const inside = (t) => days.some((d) => overlap(t, d));
  const hours = matches(text, TIMES).filter((t) => !inside(t) && free(t)).map((t) => ({ ...t, bare: isBare(t.m), dotted: isDotted(t.m), ...readTimes(t.m, clock24) })).filter((t) => t.time);
  const said = (t) => LEAD_TIME.test(text.slice(0, t.from)) || /^from\s/i.test(t.m[0]);

  const pairOf = (d) => {
    const near = hours.filter((t) => touching(text, t, d));
    const sure = hours.filter((t) => !t.bare && !t.dotted);
    // A bare number right behind the day is its time only in a field, or after "at".
    return near.find((t) => t.from > d.from && (!t.bare || !title || said(t)))
      ?? near.find((t) => !t.bare || said(t))
      ?? (title ? sure.at(-1) : hours[0]);
  };

  const result = (d, t) => {
    const spans = [];
    let time = t?.time ?? '';
    let endTime = t?.endTime ?? '';
    if (d) {
      const lead = LEAD_DATE.exec(text.slice(0, d.from));
      const span = [lead ? lead.index : d.from, d.to];
      const part = !t && wantsTime && PART_AFTER.exec(text.slice(d.to));
      if (part) {
        time = PARTS[part[1].toLowerCase()];
        span[1] += part[0].length;
      } else if (!t && wantsTime) time = d.time ?? '';
      spans.push(span);
    }
    if (t) {
      const lead = LEAD_TIME.exec(text.slice(0, t.from));
      spans.push([lead ? lead.index : t.from, t.to]);
    }
    spans.sort((a, b) => a[0] - b[0]);
    // Side by side they are one piece.
    if (spans.length === 2 && (spans[1][0] <= spans[0][1] || JOIN.test(text.slice(spans[0][1], spans[1][0])))) spans.splice(0, 2, [spans[0][0], Math.max(spans[0][1], spans[1][1])]);

    let date = d?.date;
    if (!date && time) {
      const [h, m] = time.split(':').map(Number);
      const over = h * 60 + m <= now.getHours() * 60 + now.getMinutes();
      date = plus(at.today, over && !past ? 1 : 0);
    }
    const ends = endTime && endTime <= time ? plus(date, 1) : date;
    return {
      date: toLocalDateStr(date), time, endTime, endDate: endTime ? toLocalDateStr(ends) : '', dated: Boolean(d),
      spans, words: spans.map(([a, b]) => raw.slice(a, b).trim()).join(' '),
    };
  };
  // The last day in the text counts: it is the one that was just typed.
  for (const d of [...days].reverse()) {
    const t = wantsTime ? pairOf(d) : undefined;
    if (title && d.sense !== true) {
      const alone = d.sense === 'near' && (LEAD_DATE.test(text.slice(0, d.from)) || (/[a-z]$/i.test(d.m[0]) && !/\d/.test(d.m[0]) && !text.slice(d.to).trim()));
      const near = hours.some((h) => !h.bare && touching(text, h, d)) || PART_AFTER.test(text.slice(d.to));
      if (!alone && !near) continue;
    }
    return result(d, t);
  }

  if (want === 'time' || want === 'datetime') {
    for (const t of [...hours].reverse()) {
      const last = !text.slice(t.to).trim();
      if (title && (t.bare || t.dotted) && !(said(t) && last)) continue;
      if (!title && t.bare && want !== 'time' && !said(t)) continue;
      return result(null, t);
    }
  }
  // In a field for a day, a number alone is the day of the month.
  const alone = !title && want !== 'time' && /^\s*(\d{1,2})\s*$/.exec(text);
  const date = alone && nearest((i) => wrap(at.today, i, Number(alone[1])), at);
  return date ? result({ from: 0, to: text.length, date, m: alone }, null) : null;
};

/** What a date or time field reads from what is typed into it. `want`: 'date' | 'time' | 'datetime' | 'day'. */
export const readTyped = (text, options) => read(text, options);

/** The date in the name of something. `skip`: phrases (lower case) that are to stay words. */
export const readTitle = (text, options) => read(text, { ...options, title: true });

/** The name without the words that were read, or all of it if nothing else is left. */
export const withoutSpans = (text, spans) => {
  let rest = text;
  for (const [from, to] of [...spans].reverse()) rest = `${rest.slice(0, from)} ${rest.slice(to)}`;
  rest = rest.replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,.;:!?)])/g, '$1').replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '');
  return rest || text.trim();
};
