import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { Toggle } from '../../components/ui/Toggle';
import { DialogBody } from '../../components/ui/StepDialog';
import { MODE_OPTIONS } from './modes';
import { DAILYS_COPY as copy } from './copy';

export { MODE_OPTIONS };

export const DailysSettings = ({ mode, autoSlide, onChange }) => (
  <DialogBody>
    <SettingsRows>
      <SettingsRow label={copy.show.label} description={copy.show.description}>
        <SegmentedControl ariaLabel={copy.show.label} inline size="sm" options={MODE_OPTIONS} value={mode} onChange={(v) => onChange('mode', v)} />
      </SettingsRow>
      <SettingsRow label={copy.auto.label} description={copy.auto.description}>
        <Toggle checked={autoSlide} onChange={(v) => onChange('autoSlide', v)} ariaLabel={copy.auto.label} />
      </SettingsRow>
    </SettingsRows>
  </DialogBody>
);
