/**
 * A Google Calendar item as the app keeps it, and the reading of its text.
 * Pure and without dependencies: the service worker uses it too.
 */

/** Google's event colors by colorId. */
export const GOOGLE_COLORS = {
  1: '#7986cb', // Lavender
  2: '#33b679', // Sage
  3: '#8e24aa', // Grape
  4: '#e67c73', // Flamingo
  5: '#f6bf26', // Banana
  6: '#f4511e', // Tangerine
  7: '#039be5', // Peacock
  8: '#616161', // Graphite
  9: '#3f51b5', // Blueberry
  10: '#0b8043', // Basil
  11: '#d50000', // Tomato
};

const ANSWERS = { accepted: 'yes', declined: 'no', tentative: 'maybe', needsAction: 'waiting' };
const RANK = { yes: 1, maybe: 2, waiting: 3, no: 4 };
const MAX_PEOPLE = 12;

/** The address when it is a web link, else null. */
export const webUrl = (value) => {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
};

// ─── Text ────────────────────────────────────────────────────────────────────

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014',
  hellip: '\u2026', lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201C', rdquo: '\u201D', bull: '\u2022', middot: '\u00B7',
};

const decode = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name) => {
  if (name[0] !== '#') return NAMED[name.toLowerCase()] ?? whole;
  const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
});

// A tag name is followed by a space, a slash or the end, so "<asha@example.com>" stays.
const TAG = /<\/?[a-z][a-z0-9-]*(?=[\s/>])[^>]*>|<!--[\s\S]*?-->|<![a-z][^>]*>/gi;

const stripTags = (html) => decode(html
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/(p|div|h[1-6]|ul|ol|tr)\s*>/gi, '\n')
  .replace(/<(p|div|h[1-6]|ul|ol|tr)(\s[^>]*)?>/gi, '\n')
  .replace(/<li(\s[^>]*)?>/gi, '\n\u2022 ')
  .replace(TAG, ''));

const BARE_LINK = /https?:\/\/[^\s<>"']+/g;

/** Text with its bare web addresses made into link parts. */
const linked = (text) => {
  const parts = [];
  let from = 0;
  for (const match of text.matchAll(BARE_LINK)) {
    const found = match[0].replace(/[.,;:!?)\]]+$/, '');
    const href = webUrl(found);
    if (!href) continue;
    if (match.index > from) parts.push({ text: text.slice(from, match.index) });
    parts.push({ text: found, href });
    from = match.index + found.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
};

const ANCHOR = /<a\b[^>]*?\bhref\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a\s*>/gi;
// Stands for a link while the markup around it is taken out.
const HELD = /\u0000(\d+)\u0000/;

/**
 * A description, which may be HTML, as plain parts: `{ text }` or `{ text, href }`.
 * Only web addresses become links, and no markup is ever handed on.
 */
export const textParts = (html) => {
  const links = [];
  const source = String(html ?? '')
    .replaceAll('\u0000', '')
    .replace(/\r\n?/g, '\n')
    .replace(/<(script|style)\b[\s\S]*?(<\/\1\s*>|$)/gi, '')
    .replace(/<(https?:\/\/[^\s<>]+)>/gi, '$1')
    .replace(ANCHOR, (whole, address, inner) => {
      const href = webUrl(decode(address));
      const label = stripTags(inner).trim();
      if (!href) return inner;
      links.push({ text: label || href, href });
      return `\u0000${links.length - 1}\u0000`;
    });
  const text = stripTags(source)
    .replace(/[^\S\n]*\n[^\S\n]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  // Split on the held places: text, link number, text and so on.
  return text.split(new RegExp(HELD, 'g')).flatMap((piece, i) => {
    if (i % 2) return links[Number(piece)];
    return piece ? linked(piece) : [];
  });
};

export const plainText = (html) => textParts(html).map((part) => part.text).join('');

// ─── Calls ───────────────────────────────────────────────────────────────────

const CALLS = [
  { name: 'Zoom', host: /(^|\.)zoom\.(us|com)$/, path: /^\/(j|my|w|s|wc)\// },
  { name: 'Microsoft Teams', host: /^teams\.(microsoft|live)\.com$/, path: /^\/(l\/meetup-join|meet)\// },
  { name: 'Google Meet', host: /^meet\.google\.com$/, path: /^\/./ },
  { name: 'Webex', host: /(^|\.)webex\.com$/, path: /\/(meet|join|j\.php|m\/)/ },
];

const callAt = (url) => {
  const { hostname, pathname } = new URL(url);
  return CALLS.find((call) => call.host.test(hostname) && call.path.test(pathname));
};

const foundCall = (...texts) => {
  for (const text of texts) {
    for (const part of textParts(text)) {
      const call = part.href && callAt(part.href);
      if (call) return { name: call.name, url: part.href };
    }
  }
  return null;
};

const callOf = (item) => {
  const data = item.conferenceData;
  const video = data?.entryPoints?.find((point) => point.entryPointType === 'video');
  const url = webUrl(video?.uri);
  if (url) return { name: data.conferenceSolution?.name || callAt(url)?.name || 'Video call', url };
  const meet = webUrl(item.hangoutLink);
  if (meet) return { name: 'Google Meet', url: meet };
  return foundCall(item.location, item.description);
};

// ─── Guests ──────────────────────────────────────────────────────────────────

const nameOf = (who) => who?.displayName || who?.email || '';

const guestsOf = (item) => {
  const list = (item.attendees ?? []).filter((guest) => !guest.resource);
  if (!list.length) return {};
  const count = { all: list.length, yes: 0, no: 0, maybe: 0, waiting: 0 };
  const guests = list.map((guest) => {
    const status = ANSWERS[guest.responseStatus] ?? 'waiting';
    count[status] += 1;
    return {
      name: nameOf(guest),
      status,
      me: !!guest.self,
      optional: !!guest.optional,
      rank: guest.organizer ? 0 : RANK[status],
    };
  });
  if (item.attendeesOmitted) count.omitted = true;
  const me = guests.find((guest) => guest.me);
  const people = guests
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MAX_PEOPLE)
    .map(({ rank, ...guest }) => guest);
  return { people, peopleCount: count, ...(me && { answer: me.status }) };
};

// ─── The event ───────────────────────────────────────────────────────────────

/** One item of the Events list of the Calendar API. */
export const fromGoogle = (item) => {
  const call = callOf(item);
  const organizer = item.organizer?.self ? '' : nameOf(item.organizer);
  const color = GOOGLE_COLORS[item.colorId];
  const files = item.attachments?.length ?? 0;
  return {
    id: `gcal_${item.id}`,
    title: item.summary || '(No title)',
    description: item.description || '',
    startDate: (item.start?.dateTime || item.start?.date || '').slice(0, 10),
    startTime: item.start?.dateTime ? item.start.dateTime.slice(11, 16) : '',
    endDate: (item.end?.dateTime || item.end?.date || '').slice(0, 10),
    endTime: item.end?.dateTime ? item.end.dateTime.slice(11, 16) : '',
    htmlLink: item.htmlLink || null,
    meetLink: item.hangoutLink || null,
    _source: 'gcal',
    ...(item.location && { location: item.location }),
    ...(call && { call }),
    ...(organizer && { organizer }),
    ...guestsOf(item),
    ...(item.status === 'tentative' && { tentative: true }),
    ...(item.recurringEventId && { repeats: true }),
    ...(files && { files }),
    ...(color && { color }),
  };
};
