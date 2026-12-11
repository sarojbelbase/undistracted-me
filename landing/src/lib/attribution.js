// First-touch attribution helpers for the landing site. Pure functions plus
// one small browser glue function. No dependencies, safe to unit test.

export const FT_KEY = "um_first_touch";
export const MAX_LEN = 40;

const STORE_HOSTS = {
  "chromewebstore.google.com": "chrome",
  "addons.mozilla.org": "firefox",
  "microsoftedge.microsoft.com": "edge",
  "app.undistracted.me": "web",
};

// [domain, source, medium]. First match wins; a host matches a domain when it
// equals it or is a subdomain of it. More specific hosts come first.
const REFERRERS = [
  ["chromewebstore.google.com", "chrome_web_store", "referral"],
  ["gemini.google.com", "gemini", "ai"],
  ["chatgpt.com", "chatgpt", "ai"],
  ["chat.openai.com", "chatgpt", "ai"],
  ["perplexity.ai", "perplexity", "ai"],
  ["claude.ai", "claude", "ai"],
  ["copilot.microsoft.com", "copilot", "ai"],
  ["producthunt.com", "producthunt", "referral"],
  ["reddit.com", "reddit", "social"],
  ["linkedin.com", "linkedin", "social"],
  ["lnkd.in", "linkedin", "social"],
  ["instagram.com", "instagram", "social"],
  ["facebook.com", "facebook", "social"],
  ["t.co", "x", "social"],
  ["x.com", "x", "social"],
  ["twitter.com", "x", "social"],
  ["news.ycombinator.com", "hackernews", "referral"],
  ["bing.com", "bing", "search"],
  ["duckduckgo.com", "duckduckgo", "search"],
  ["addons.mozilla.org", "amo", "referral"],
  ["github.com", "github", "referral"],
  ["alternativeto.net", "alternativeto", "referral"],
];

export function clip(value, max = MAX_LEN) {
  return String(value ?? "").trim().slice(0, max);
}

function bareHost(host) {
  return String(host || "").toLowerCase().replace(/^www\./, "");
}

function hostMatches(host, domain) {
  return host === domain || host.endsWith("." + domain);
}

function isGoogleSearch(host) {
  return /^google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host);
}

/**
 * Classify a referrer host into { source, medium }. Returns null for no host.
 */
export function classifyReferrerHost(rawHost) {
  const host = bareHost(rawHost);
  if (!host) return null;
  for (const [domain, source, medium] of REFERRERS) {
    if (hostMatches(host, domain)) return { source, medium };
  }
  if (isGoogleSearch(host)) return { source: "google", medium: "search" };
  return { source: clip(host), medium: "referral" };
}

/**
 * Priority: utm_source, then known referrer host, then direct.
 * `search` is a query string, `referrer` is document.referrer and `origin` is
 * location.origin (a same-origin referrer does not count).
 */
export function classifySource({ search = "", referrer = "", origin = "" } = {}) {
  const params = new URLSearchParams(search);
  const utmSource = clip(params.get("utm_source"));
  const utmMedium = clip(params.get("utm_medium"));
  const campaign = clip(params.get("utm_campaign"));

  let refHost = "";
  let refStored = "";
  if (referrer) {
    try {
      const u = new URL(referrer);
      if (u.origin !== origin) {
        refHost = u.hostname;
        refStored = clip(u.hostname + u.pathname.replace(/\/$/, ""));
      }
    } catch {
      /* ignore malformed referrer */
    }
  }
  const ref = classifyReferrerHost(refHost);

  if (utmSource) {
    return {
      source: utmSource,
      medium: utmMedium || ref?.medium || "none",
      campaign,
      referrer: refStored,
    };
  }
  if (ref) {
    return {
      source: ref.source,
      medium: utmMedium || ref.medium,
      campaign,
      referrer: refStored,
    };
  }
  return { source: "direct", medium: utmMedium || "none", campaign, referrer: "" };
}

export function buildFirstTouch({ search, referrer, origin, pathname, now = Date.now() }) {
  const c = classifySource({ search, referrer, origin });
  return {
    source: c.source,
    medium: c.medium,
    campaign: c.campaign,
    referrer: c.referrer,
    landing_path: clip(pathname || "/"),
    ts: now,
  };
}

export function readFirstTouch(storage) {
  try {
    const raw = storage.getItem(FT_KEY);
    if (!raw) return null;
    const ft = JSON.parse(raw);
    return ft && typeof ft === "object" && ft.source ? ft : null;
  } catch {
    return null;
  }
}

/** Saves only if absent. Returns the stored first touch (existing or new). */
export function saveFirstTouch(storage, ft) {
  const existing = readFirstTouch(storage);
  if (existing) return existing;
  try {
    storage.setItem(FT_KEY, JSON.stringify(ft));
  } catch {
    /* storage unavailable: still return the computed value */
  }
  return ft;
}

/** True when the first touch names a real source (UTM or referrer), not "direct". */
export function isKnownSource(ft) {
  return !!(ft && ft.source && ft.source !== "direct");
}

/** PostHog anonymous ids are UUIDs; accept only plain id characters. */
const DISTINCT_ID = /^[A-Za-z0-9-]{8,64}$/;

export function storeFromUrl(href) {
  try {
    return STORE_HOSTS[new URL(href).hostname] || null;
  } catch {
    return null;
  }
}

function cleanPlacement(placement) {
  return (
    String(placement || "unknown")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .slice(0, MAX_LEN - "landing_".length) || "unknown"
  );
}

/**
 * Adds utm_source/utm_medium/utm_campaign to a store or web app URL. Existing
 * utm params on the link are kept. Non-store URLs are returned unchanged.
 * Web app links also carry `ph_did` (this visitor's PostHog anonymous id) so
 * app.undistracted.me continues as the same person instead of a new one.
 */
export function decorateStoreUrl(href, ft, placement, distinctId) {
  const store = storeFromUrl(href);
  if (!store) return href;
  try {
    const u = new URL(href);
    const set = (k, v) => {
      if (!u.searchParams.has(k)) u.searchParams.set(k, clip(v));
    };
    set("utm_source", ft?.source || "direct");
    set("utm_medium", ft?.medium || "none");
    set("utm_campaign", "landing_" + cleanPlacement(placement));
    if (store === "web" && DISTINCT_ID.test(String(distinctId || ""))) {
      u.searchParams.set("ph_did", distinctId);
    }
    return u.toString();
  } catch {
    return href;
  }
}

/** Placement = closest [data-placement], else closest section id, else unknown. */
export function placementOf(el) {
  const p = el.closest?.("[data-placement]");
  if (p?.dataset.placement) return p.dataset.placement;
  const s = el.closest?.("section[id], header[id], footer[id], [id]");
  return s?.id || "unknown";
}

const NO_SAVE_PATHS = /^\/(welcome|uninstalled)(\/|$)/;

/**
 * Browser glue: compute/save first touch, register super properties and the
 * person $set_once. Returns the first touch (or null).
 */
export function initAttribution(win = window) {
  let ft = null;
  try {
    const { location, document, localStorage } = win;
    if (NO_SAVE_PATHS.test(location.pathname)) {
      ft = readFirstTouch(localStorage);
    } else {
      ft = saveFirstTouch(
        localStorage,
        buildFirstTouch({
          search: location.search,
          referrer: document.referrer,
          origin: location.origin,
          pathname: location.pathname,
        }),
      );
    }
    const ph = win.posthog;
    if (ft && ph && typeof ph.register_once === "function") {
      const props = {
        ft_source: ft.source,
        ft_medium: ft.medium,
        ft_campaign: ft.campaign,
        ft_referrer: ft.referrer,
        ft_landing_path: ft.landing_path,
      };
      ph.register_once(props);
      ph.capture("$set", { $set_once: props });
    }
  } catch {
    /* never break the page */
  }
  win.__umFirstTouch = ft;
  return ft;
}
