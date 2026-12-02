/**
 * ActivityList: what an AI app just did, in words.
 *
 * v1 printed raw tool names (`save_to_pocket`) beside a tiny check or cross. Now
 * each row reads "Saved to Pocket", carries its group icon, says plainly when a
 * call failed, and shows a compact relative time. It is the person's audit trail,
 * so it has to be readable at a glance.
 *
 * Shows the six most recent calls, with a way to reveal the rest of the ring
 * (the service worker keeps ACTIVITY_LIMIT = 50, the tab loads 20).
 *
 * Props:
 *   entries - newest first: Array<{ tool: string, time: number, ok: boolean }>
 *
 * @since 5.1.0
 */
import { useState } from 'react';
import { Plug } from 'react-bootstrap-icons';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { formatActivityTime } from '../../../hooks/useMcpConfig';
import { describeTool } from './mcpCopy';
import { GROUP_ICONS, FALLBACK_GROUP_ICON } from './groupIcons';

const COLLAPSED_COUNT = 6;

export function ActivityList({ entries }) {
  const [showAll, setShowAll] = useState(false);

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={<Plug size={22} color="var(--w-ink-3)" />}
        title="No calls yet"
        text="When an AI app uses Undistracted Me, each call shows up here."
      />
    );
  }

  const rows = showAll ? entries : entries.slice(0, COLLAPSED_COUNT);
  const hidden = entries.length - rows.length;

  return (
    <div>
      <ul className="um-act">
        {rows.map((entry, i) => {
          const { group, text } = describeTool(entry.tool);
          const Icon = GROUP_ICONS[group] ?? FALLBACK_GROUP_ICON;
          return (
            <li key={`${entry.time}-${i}`} className="um-act__row">
              <span className="um-act__icon" aria-hidden="true">
                <Icon size={12} />
              </span>
              <span className="um-act__text">{text}</span>
              {!entry.ok && <span className="um-act__fail">Failed</span>}
              <time className="um-act__time">{formatActivityTime(entry.time)}</time>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <div className="um-act__more">
          <Button variant="ghost" size="sm" onClick={() => setShowAll(true)}>
            Show {hidden} more
          </Button>
        </div>
      )}
    </div>
  );
}
