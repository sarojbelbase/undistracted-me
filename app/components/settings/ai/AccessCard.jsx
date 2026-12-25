/**
 * AccessCard: one access group (Blocking, Pocket, Events, Profiles, Subscriptions).
 *
 * v1 showed four identical rows with just a name and a switch, so nobody could
 * tell what "Pocket" meant for an AI. Each card now says what the group lets an
 * AI read and what it lets it change, in plain words (recognition over recall).
 *
 * The chips make the access level visible instead of hiding it in a hint:
 *   - read chips are neutral,
 *   - change chips are accent-tinted when allowed,
 *   - and when "Read only" is the chosen level, change chips go dashed with a
 *     lock, so the consequence of that choice is visible on every card.
 *
 * Props:
 *   group     - an entry of ACCESS_GROUPS
 *   enabled   - this group is switched on
 *   canChange - the global access level allows changes
 *   onToggle  - (next: boolean) => void
 *
 * @since 5.1.0
 */
import { LockFill, PencilFill } from '../../../icons';
import { Toggle } from '../../ui/Toggle';
import { GROUP_ICONS } from './groupIcons';
import { ai } from '../copy/ai';

export function AccessCard({ group, enabled, canChange, onToggle }) {
  const Icon = GROUP_ICONS[group.key];

  return (
    <div className={`um-access ${enabled ? 'is-on' : ''}`} data-setting={`ai-group-${group.key}`}>
      <span className="um-access__icon" aria-hidden="true">
        <Icon size={15} />
      </span>

      <div className="um-access__body">
        <p className="um-access__title">{group.title}</p>
        <ul className="um-access__caps" aria-label={ai.text.groups.capabilities(group.title)}>
          {group.reads.map((read) => (
            <li key={read} className="um-cap">
              <span className="um-sr-only">{ai.text.groups.canRead} </span>
              {read}
            </li>
          ))}
          {group.changes.map((change) => (
            <li key={change} className={`um-cap um-cap--change ${canChange ? '' : 'is-locked'}`}>
              {canChange ? (
                <PencilFill size={8} aria-hidden="true" />
              ) : (
                <LockFill size={8} aria-hidden="true" />
              )}
              <span className="um-sr-only">
                {canChange ? ai.text.groups.canChange : ai.text.groups.locked}{' '}
              </span>
              {change}
            </li>
          ))}
        </ul>
      </div>

      <Toggle checked={enabled} onChange={onToggle} ariaLabel={group.title} />
    </div>
  );
}
