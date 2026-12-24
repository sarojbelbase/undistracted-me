/** How a tab reads its words. A row is named by its anchor, the id search jumps to. */
import { isExtension } from '../../../utilities/isExtension';

/**
 * The line under a row: a string, one per option or nothing. A line about
 * privacy or deleting is keyed `hintFact` or `warning` and shows the same way.
 * `elsewhere` takes its place on the website and on phones.
 */
export const hintOf = (row, value) => {
  if (row.elsewhere && !isExtension()) return row.elsewhere;
  const hint = row.hint ?? row.hintFact ?? row.warning;
  return typeof hint === 'object' ? hint[value] : hint;
};

/** What SettingsRow needs. `value` picks the hint when there is one per option. */
export const rowProps = (rows, anchor, value) => ({
  anchor,
  label: rows[anchor].title ?? rows[anchor].label,
  description: hintOf(rows[anchor], value),
});
