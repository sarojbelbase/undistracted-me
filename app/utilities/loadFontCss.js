/**
 * Font stylesheet loaders. Each helper appends a <link rel="stylesheet"> once
 * (idempotent) from JS. A stylesheet added by script is not render-blocking,
 * so first paint never waits on it, and the extension CSP needs no inline
 * onload handler.
 */

const GOOGLE_SANS_HREF =
  "https://fonts.googleapis.com/css2?family=Google+Sans:ital,wght@0,400;0,500;0,700;1,400&display=swap";

// Self-hosted (public/fonts/), so it resolves from the extension package or
// the web app root without a third-party request.
const BRICOLAGE_HREF = "/fonts/bricolage-grotesque.css";

export function loadFontCss(href) {
  if (typeof document === "undefined") return;
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

/** Google Sans: the UI face. Not OFL, so it stays on Google Fonts. */
export function loadGoogleSans() {
  loadFontCss(GOOGLE_SANS_HREF);
}

/** Bricolage Grotesque: only the support dialog uses it. */
export function loadBricolage() {
  loadFontCss(BRICOLAGE_HREF);
}
