/** The kinds of line as items for an ActionMenu. */
import { NOTES_COPY } from '../copy';
import { BLOCKS } from './formats';

const COPY = NOTES_COPY.format.blocks;

export function blockItems({ now, onPick, withRule = true }) {
  return BLOCKS.filter((block) => withRule || block.id !== 'rule').flatMap(({ id, Icon, group }) => [
    ...(group ? [{ divider: true }] : []),
    {
      label: COPY[id].label,
      hint: COPY[id].sign,
      icon: <Icon size={15} />,
      checked: id === 'rule' ? undefined : id === now,
      onSelect: () => onPick(id),
    },
  ]);
}
