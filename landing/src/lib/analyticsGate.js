// Keeps local and preview builds of the landing site out of PostHog.
// Same host list as app/utilities/telemetry/environment.js (keep in sync):
// localhost, 127.x, 0.0.0.0, ::1, LAN IPs, *.localhost, *.test, *.local and
// Cloudflare *.pages.dev previews. Pure and dependency-free: the source string
// is passed into BaseLayout's inline script, so it is unit tested here.

export const DEV_HOST_SOURCE =
  "^(?:localhost|0\\.0\\.0\\.0|\\[?::1\\]?|127(?:\\.\\d{1,3}){3}|10(?:\\.\\d{1,3}){3}|192\\.168(?:\\.\\d{1,3}){2}|172\\.(?:1[6-9]|2\\d|3[01])(?:\\.\\d{1,3}){2})$|\\.(?:localhost|test|local|pages\\.dev)$";

export function isDevHost(hostname) {
  const host = String(hostname || "").trim().toLowerCase().replace(/\.$/, "");
  return host !== "" && new RegExp(DEV_HOST_SOURCE, "i").test(host);
}

/**
 * Should the page load PostHog? `dev=1` in the query marks a page opened by an
 * unpacked extension build (welcome / uninstalled). `inDev` forces it on.
 */
export function shouldLoadPostHog({ hostname = "", search = "", inDev = false } = {}) {
  if (inDev) return true;
  if (isDevHost(hostname)) return false;
  try {
    if (new URLSearchParams(search).get("dev") === "1") return false;
  } catch {
    /* malformed query: treat as real */
  }
  return true;
}
