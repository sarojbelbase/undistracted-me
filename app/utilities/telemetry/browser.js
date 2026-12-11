/**
 * Browser detection: pure and context-agnostic (works in a page and in the
 * service worker). Returns one of chrome | brave | edge | opera | vivaldi |
 * firefox | other.
 *
 * Order: `navigator.brave` (Brave hides itself from UA and brands), then
 * UA-CH brands, then the UA string.
 */

export const BROWSER_CODES = Object.freeze([
  'chrome', 'brave', 'edge', 'opera', 'vivaldi', 'firefox', 'other',
]);

/**
 * @param {object} [nav] navigator-like (defaults to the global navigator)
 * @returns {string} a browser code
 */
export function detectBrowser(nav = globalThis.navigator) {
  try {
    if (!nav) return 'other';
    if (nav.brave) return 'brave';

    const brands = (nav.userAgentData?.brands ?? []).map((b) => String(b.brand ?? ''));
    const has = (re) => brands.some((b) => re.test(b));
    if (has(/brave/i)) return 'brave';
    if (has(/edge/i)) return 'edge';
    if (has(/opera/i)) return 'opera';
    if (has(/vivaldi/i)) return 'vivaldi';

    const ua = String(nav.userAgent ?? '');
    if (/firefox\//i.test(ua)) return 'firefox';
    if (/edg(e|a|ios)?\//i.test(ua)) return 'edge';
    if (/opr\/|opera/i.test(ua)) return 'opera';
    if (/vivaldi/i.test(ua)) return 'vivaldi';
    if (/chrome\/|chromium\/|crios\//i.test(ua)) return 'chrome';
    return 'other';
  } catch {
    return 'other';
  }
}
