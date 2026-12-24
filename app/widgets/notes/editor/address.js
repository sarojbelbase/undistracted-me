/** Web addresses in a note: what counts as one, and how a typed one is completed. No Lexical here. */

const SCHEME = /^(https?:\/\/|mailto:|tel:)/i;
const HOST = /^(localhost|[\p{L}\p{M}\p{N}-]+(\.[\p{L}\p{M}\p{N}-]+)*\.[\p{L}\p{M}]{2,}|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?#]\S*)?$/iu;
const MAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

/** `example.com` becomes `https://example.com`. Null when it cannot be opened. */
export function cleanAddress(typed) {
  const text = (typed ?? '').trim();
  if (!text || /\s/.test(text)) return null;
  if (SCHEME.test(text)) return text.replace(SCHEME, '') ? text : null;
  if (MAIL.test(text)) return `mailto:${text}`;
  if (!HOST.test(text)) return null;
  return `${/^(localhost|\d)/i.test(text) ? 'http' : 'https'}://${text}`;
}

const CLOSING = /[.,;:!?*_~|\]}]+$/;
const IN_TEXT = /(?<![\p{L}\p{M}\p{N}])(?:https?:\/\/|www\.)[^\s<>"'`]+/giu;

/** The address at the start of a word. Closing signs are not part of it. */
function addressOf(word) {
  let found = word.replace(CLOSING, '');
  // `(see https://a.com)` ends before the bracket, `/Foo_(bar)` does not.
  while (found.endsWith(')') && found.split(')').length > found.split('(').length) {
    found = found.slice(0, -1).replace(CLOSING, '');
  }
  // `?c=*1*` has the pair of its last sign, so that belongs to it.
  const last = /^[*_~]+/.exec(word.slice(found.length))?.[0];
  if (last && found.includes(last)) found += last;
  const url = cleanAddress(found);
  return url && /[\p{L}\p{M}\p{N}]\.[\p{L}\p{N}]|localhost/u.test(found) ? { text: found, url } : null;
}

/** The web addresses in a text, each as { from, to, text, url }. The editor and the preview link the same ones. */
export function addressesIn(text) {
  return [...text.matchAll(IN_TEXT)].flatMap((match) => {
    const found = addressOf(match[0]);
    return found ? [{ from: match.index, to: match.index + found.text.length, ...found }] : [];
  });
}

export const isAddress = (text) => /^(https?:\/\/|www\.|mailto:)\S+$/i.test(text.trim()) && cleanAddress(text) !== null;
