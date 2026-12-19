import { loadFontCss } from "./loadFontCss";

// Self-hosted (public/fonts/source-serif-4.css, SIL Open Font License).
const SOURCE_SERIF_HREF = "/fonts/source-serif-4.css";

/**
 * loadSourceSerif: lazy-load "Source Serif 4" (the Notes widget's serif face)
 * on first use. Idempotent: a second caller (e.g. Pocket) reuses the same
 * <link>, so the font is fetched once.
 */
export function loadSourceSerif() {
  loadFontCss(SOURCE_SERIF_HREF);
}
