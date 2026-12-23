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
import { SUBSCRIPTIONS_COPY as copy } from './copy';
import { DialogBody } from '../../components/ui/StepDialog';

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
    <DialogBody>
      {rows.length > 0 && (
        <SettingsSection title={copy.spending.title}>
          <p className="text-sm tabular-nums text-[var(--w-ink-2)]">
            {copy.spending.total(monthly, yearly)}
          </p>
        </SettingsSection>
      )}

      <SettingsSection title={copy.list.title}>
        {rows.length === 0 ? (
          <p className="text-sm text-[var(--w-ink-4)]">{copy.list.empty}</p>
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
                  { text: row.paused ? copy.list.paused : copy.list.next(row.next.format('D MMM')), accent: true },
                ]}
                label={row.paused ? copy.pausedTag : formatIn(row.daysAway)}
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
        {copy.add}
      </Button>

      {hydrated && (
        <SettingsSection title={copy.display.title}>
          <SettingsToggleRow
            label={copy.total.label}
            hint={copy.total.hint}
            checked={prefs.showMonthlyTotal !== false}
            onChange={(next) => updatePrefs({ showMonthlyTotal: next })}
            ariaLabel={copy.total.label}
          />
        </SettingsSection>
      )}
    </DialogBody>
  );
};
