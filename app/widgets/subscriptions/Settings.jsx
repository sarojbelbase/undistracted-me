import { useMemo } from 'react';
import dayjs from 'dayjs';
import { PlusLg } from '../../icons';
import { Button } from '../../components/ui/Button';
import { ListPanel, ListPanelRow } from '../../components/ui/ListPanel';
import { SettingsSection, SettingsToggleRow } from '../../components/ui/SettingsSection';
import { useSubscriptions } from './useSubscriptions';
import { getPrefs, updatePrefs } from './subscriptionsStore';
import { removeSubWithUndo } from './removeWithUndo';
import { Avatar } from './Avatar';
import { CYCLE_MAP, computeRows, fmtMoney, formatIn, formatTotals, totalsByCurrency } from './utils';

/**
 * Manage list. Rendered in the ⋯ settings modal (and reused by the "+N more"
 * dialog): spending summary, every subscription as a ListPanelRow, and a
 * "Add subscription" action. Pause/resume lives in the edit dialog.
 */
export const Settings = ({ onAdd, onEdit }) => {
  const { items, hydrated } = useSubscriptions();
  const prefs = getPrefs();

  const rows = useMemo(() => computeRows(items, dayjs()), [items]);
  const totals = useMemo(() => totalsByCurrency(items), [items]);
  const monthly = formatTotals(totals);
  const yearly = formatTotals(totals, 12);

  return (
    <div className="flex flex-col gap-5 p-1">
      {rows.length > 0 && (
        <SettingsSection title="Spending">
          <p className="text-sm tabular-nums text-[var(--w-ink-2)]">
            {monthly} a month · {yearly} a year
          </p>
        </SettingsSection>
      )}

      <SettingsSection title="Subscriptions">
        {rows.length === 0 ? (
          <p className="text-sm text-[var(--w-ink-4)]">Nothing here yet.</p>
        ) : (
          <ListPanel
            items={rows}
            renderItem={(row) => (
              <ListPanelRow
                key={row.id}
                avatar={<Avatar sub={row} size="lg" />}
                title={row.name}
                meta={[
                  `${fmtMoney(row.amount, row.currency)}/${CYCLE_MAP[row.cycle]?.per}`,
                  { text: row.paused ? 'paused' : `next ${row.next.format('D MMM')}`, accent: true },
                ]}
                label={row.paused ? 'Paused' : formatIn(row.daysAway)}
                onClick={() => onEdit?.(row.id)}
                onEdit={() => onEdit?.(row.id)}
                onDelete={() => removeSubWithUndo(row.id)}
              />
            )}
          />
        )}
      </SettingsSection>

      <Button variant="soft" size="md" onClick={onAdd} style={{ width: '100%' }}>
        <PlusLg size={13} />
        Add subscription
      </Button>

      {hydrated && (
        <SettingsSection title="Display">
          <SettingsToggleRow
            label="Show monthly total"
            hint="On the small 1×1 card, show the combined monthly cost instead of the next renewal."
            checked={prefs.showMonthlyTotal !== false}
            onChange={(next) => updatePrefs({ showMonthlyTotal: next })}
            ariaLabel="Show monthly total"
          />
        </SettingsSection>
      )}
    </div>
  );
};
