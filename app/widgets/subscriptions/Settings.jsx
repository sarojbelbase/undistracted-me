import { DialogBody } from '../../components/ui/StepDialog';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { SUBSCRIPTIONS_COPY } from './copy';
import { getPrefs, updatePrefs } from './subscriptionsStore';
import { useSubscriptions } from './useSubscriptions';

const copy = SUBSCRIPTIONS_COPY.settings;
const FACES = [
  { value: 'total', label: copy.total },
  { value: 'next', label: copy.next },
];

/** The subscriptions themselves are added, changed and removed on the full page. */
export const Settings = () => {
  useSubscriptions(); // the prefs live next to them
  const total = getPrefs().showMonthlyTotal !== false;
  return (
    <DialogBody>
      <SettingsRows>
        <SettingsRow label={copy.smallest.label} description={copy.smallest.hint}>
          <SegmentedControl
            inline
            size="sm"
            ariaLabel={copy.smallest.label}
            options={FACES}
            value={total ? 'total' : 'next'}
            onChange={(v) => updatePrefs({ showMonthlyTotal: v === 'total' })}
          />
        </SettingsRow>
      </SettingsRows>
    </DialogBody>
  );
};
