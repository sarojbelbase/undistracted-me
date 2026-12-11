/**
 * Largest amount font (px) for the expense face at a size in cells. The amount
 * is then fitted down to the card width, so this is only the ceiling.
 */
export function amountCap(cols, rows) {
  if (cols === 1 && rows === 1) return 30;
  if (rows === 1) return 34;
  if (cols >= 3) return 46;
  return 38;
}
