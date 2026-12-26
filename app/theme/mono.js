/**
 * Colors that mean something, or belong to somebody, inside a widget: a stock
 * that went down, a calendar, a brand. In the Retro style everything on a card
 * has the card's one ink instead, and off the cards the ink of the page. So such
 * a color is wrapped in `mono`: only Retro sets `--w-mono` (theme/retro.js).
 *
 * The meaning has to be there without the color too: a sign, a word, an arrow.
 */
export const mono = (color) => `var(--w-mono, ${color})`;

/** What stands on such a color. */
export const onMono = (color) => `var(--w-on-mono, ${color})`;
