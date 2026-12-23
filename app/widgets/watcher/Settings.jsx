import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { SettingsField, SettingsSection } from "../../components/ui/SettingsSection";
import { WATCHER_COPY as copy } from "./copy";
import { DialogBody } from '../../components/ui/StepDialog';

const ITEM_OPTIONS = [
  { value: 3, label: "3" },
  { value: 4, label: "4" },
  { value: 5, label: "5" },
  { value: 8, label: "8" },
];

/**
 * Settings: Page Watcher's card settings. Only the card face length is a view
 * preference; watch data and check intervals live in the watcher store.
 */
export const Settings = ({ id, widgetItems, onChange, onClose }) => (
  <DialogBody>
    <SettingsSection>
      <SettingsField label={copy.pages.label}>
        <SegmentedControl
          ariaLabel={copy.pages.label}
          options={ITEM_OPTIONS}
          value={widgetItems}
          onChange={onChange}
        />
      </SettingsField>
    </SettingsSection>
  </DialogBody>
);
