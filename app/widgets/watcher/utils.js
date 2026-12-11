/**
 * Page Watcher: pure text helpers. Runs in both the page and the service
 * worker, so keep this free of DOM-at-module-load and chrome.* usage.
 * DOMParser is only referenced inside functions (available in both contexts).
 */

/** Lowercased hostname without a leading "www.", falling back to the raw input. */
export function hostFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Collapses all whitespace runs to single spaces and trims. */
export function normalizeText(text) {
  return (text || "").replace(/\s+/g, " ").trim();
}

/** Truncates to `max` chars with an ellipsis, on a normalized single line. */
export function truncate(text, max = 120) {
  const t = normalizeText(text);
  if (t.length <= max) return t;
  return t.slice(0, max - 1).trimEnd() + "…";
}

/**
 * FNV-1a 32-bit hash of the normalized text. Deterministic and dependency-free,
 * so a change in the page text reliably flips the signature.
 */
export function hashText(text) {
  let h = 0x811c9dc5;
  const s = normalizeText(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * Narrows the extracted text with an optional regex so only the part the user
 * cares about is compared (e.g. `\$[\d,]+\.\d{2}` for a price). Returns:
 *  - the full normalized text when no pattern is given (or the pattern is
 *    invalid, which degrades gracefully instead of throwing),
 *  - the first capture group (or the whole match) when it matches,
 *  - "" when a pattern is set but does not match.
 */
export function applyRegex(text, pattern) {
  const t = normalizeText(text);
  if (!pattern) return t;
  try {
    const m = t.match(new RegExp(pattern, "i"));
    if (m) return (m[1] !== undefined ? m[1] : m[0]).trim();
    return "";
  } catch {
    return t;
  }
}

/**
 * A currency amount: a symbol or code ($ € £ ₹ Rs रु रू USD EUR GBP INR NPR)
 * followed by a number with thousands separators and an optional decimal.
 */
const PRICE_RE = /(?:\$|€|£|₹|Rs\.?|रु|रू|USD|EUR|GBP|INR|NPR)\s?[0-9][0-9,]*(?:\.[0-9]{1,2})?/i;

/**
 * Returns the first currency amount found in the text (e.g. "$1,299.99"),
 * or null when the page has none. Used to surface a product price when the
 * user watches a whole page instead of a specific element.
 */
export function extractFirstPrice(text) {
  const t = normalizeText(text);
  if (!t) return null;
  const m = t.match(PRICE_RE);
  return m ? m[0] : null;
}

/** Parses a numeric amount out of a price string ("$1,299.99" → 1299.99). */
function parsePrice(str) {
  const m = (str || "").match(PRICE_RE);
  if (!m) return null;
  const n = parseFloat(m[0].replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** The currency glyph/prefix from a price string ("$1,299.99" → "$", "Rs. 500" → "Rs"). */
function currencyPrefix(str) {
  const m = (str || "").match(PRICE_RE);
  return m ? m[0].replace(/[0-9.,\s]/g, "") || "$" : "$";
}

/**
 * Computes a change indicator between two price strings. Returns
 * { dir: "up"|"down", text } (e.g. { dir: "down", text: "$200" }) or null when
 * either side is not a price or the amounts are equal.
 */
export function priceDelta(value, prevValue) {
  if (!value || !prevValue) return null;
  const a = parsePrice(value);
  const b = parsePrice(prevValue);
  if (a == null || b == null || a === b) return null;
  const diff = a - b;
  const abs = Math.abs(diff);
  const decimals = Number.isInteger(abs) ? 0 : 2;
  const fmt = abs.toFixed(decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return { dir: diff > 0 ? "up" : "down", text: `${currencyPrefix(value)}${fmt}` };
}

/**
 * The single visual state of a watch, in precedence order: changed (unread),
 * error, paused, new (never checked), ok. Drives the row glyph and tone.
 */
export function watchState(watch) {
  if (watch.newChange) return "changed";
  if (watch.status === "error") return "error";
  if (!watch.enabled) return "paused";
  if (!watch.lastCheckedAt) return "new";
  return "ok";
}

const CURRENCY_SYMBOL = {
  USD: "$", EUR: "€", GBP: "£", INR: "₹", NPR: "रु", JPY: "¥", AUD: "$", CAD: "$",
  CHF: "Fr", SEK: "kr", NOK: "kr", DKK: "kr", KRW: "₩", CNY: "¥", RUB: "₽",
};

/** Normalizes a raw numeric amount ("1.299,99" EU, "1,299.99" US, "1299.99") to a clean "1299.99" string. */
function normalizeAmount(raw) {
  const s = String(raw || "").trim().replace(/[^\d.,]/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) return s.replace(/\./g, "").replace(",", ".");
  return s.replace(/,/g, "");
}

/** Formats a numeric amount with thousands separators ("1299.99" → "1,299.99"). */
function withCommas(n) {
  const [i, f] = n.split(".");
  const out = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return f ? `${out}.${f}` : out;
}

/** Builds a display price ("1299.99", "USD") → "$1,299.99". */
function formatPrice(value, currency) {
  const raw = normalizeAmount(value);
  if (!raw) return null;
  const sym = CURRENCY_SYMBOL[String(currency || "").toUpperCase()] || "";
  return `${sym}${withCommas(raw)}`;
}

/** Extracts the price from schema.org JSON-LD blocks ("price" + "priceCurrency"). */
function extractJsonLdPrice(html) {
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html || ""))) {
    const block = m[1];
    const price = /"price"\s*:\s*"?([0-9][0-9.,]*)"?/.exec(block);
    if (!price) continue;
    const currency = /"priceCurrency"\s*:\s*"([A-Za-z]{3})"/.exec(block);
    return { value: price[1], currency: currency ? currency[1].toUpperCase() : "" };
  }
  return null;
}

/** Extracts the price from Open Graph / product / microdata meta tags. */
function extractMetaPrice(html) {
  const amount =
    /<meta[^>]+(?:property|name)=["'](?:og:price:amount|product:price:amount|twitter:data1)["'][^>]*content=["']([^"']+)["']/i.exec(html || "") ||
    /<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:price:amount|product:price:amount)["']/i.exec(html || "") ||
    /<meta[^>]+itemprop=["']price["'][^>]*content=["']([^"']+)["']/i.exec(html || "") ||
    /<meta[^>]+content=["']([^"']+)["'][^>]*itemprop=["']price["']/i.exec(html || "");
  if (!amount) return null;
  const currency =
    /(?:property|name)=["'](?:og:price:currency|product:price:currency)["'][^>]*content=["']([^"']+)["']/i.exec(html || "") ||
    /<meta[^>]+itemprop=["']priceCurrency["'][^>]*content=["']([^"']+)["']/i.exec(html || "");
  return { value: amount[1], currency: currency ? currency[1].toUpperCase() : "" };
}

/**
 * Dynamic price extraction: pulls the product price from the structured data
 * the page already publishes for search engines (JSON-LD, then meta tags), then
 * falls back to the first visible currency amount. Returns a formatted display
 * price ("$1,299.99") or null when the page has no recognizable price.
 */
export function extractPrice(html) {
  if (!html) return null;
  const jsonLd = extractJsonLdPrice(html);
  if (jsonLd) return formatPrice(jsonLd.value, jsonLd.currency);
  const meta = extractMetaPrice(html);
  if (meta) return formatPrice(meta.value, meta.currency);
  return extractFirstPrice(extractText(html));
}

function decodeEntities(str) {
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#0*39;/g, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&quot;/gi, '"');
}

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ");
}

function safeQuery(doc, selector) {
  try {
    return doc.querySelector(selector);
  } catch {
    return null;
  }
}

/**
 * Extracts the meaningful text from an HTML document. When a selector is given,
 * returns only that element's text; otherwise returns the whole body. Removes
 * scripts, styles and hidden nodes first so the comparison ignores noise.
 */
export function extractText(html, selector = "") {
  if (typeof DOMParser === "undefined") {
    // Rare fallback (no DOMParser): strip tags and decode a few entities.
    return decodeEntities(stripTags(html || "")).replace(/\s+/g, " ").trim();
  }
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  doc.querySelectorAll("script, style, noscript, template, svg, [hidden]").forEach((n) => n.remove());
  const el = selector ? safeQuery(doc, selector) : null;
  const text = (el ? el.textContent : doc.body?.textContent) || "";
  return normalizeText(text);
}

/** Pulls the document <title>, entity-decoded and trimmed. */
export function extractTitle(html) {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html || "");
  return m ? decodeEntities(m[1]).replace(/\s+/g, " ").trim() : "";
}

/**
 * How many watches fit the card face for a size in cells. Whole rows only.
 * 2x1 -> 1 (the latest), 2x2 -> 3, 2x3 -> 5.
 */
export function watcherFaceSlots(cols, rows) {
  if (rows >= 3) return 5;
  if (rows === 2) return 3;
  return 1;
}
