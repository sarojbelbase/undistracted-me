import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { Toggle } from "../../components/ui/Toggle";

import { MODE_OPTIONS } from "./modes";
import { DAILYS_COPY as copy } from "./copy";

export { MODE_OPTIONS };

export const DailysSettings = ({ mode, autoSlide, onChange }) => (
  <div className="flex flex-col gap-4">
    <SegmentedControl
      label={copy.show.label}
      options={MODE_OPTIONS}
      value={mode}
      onChange={(v) => onChange("mode", v)}
    />
    <div style={{ height: 1, background: 'var(--w-divider)', marginTop: -4, marginBottom: -4 }} />
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
      <div>
        <span className="w-label">{copy.auto.label}</span>
        <p style={{
          fontSize: '10.5px', color: 'var(--w-ink-5)',
          marginTop: -4, lineHeight: 1.4,
        }}>
          {copy.auto.hint}
        </p>
      </div>
      <Toggle
        checked={autoSlide}
        onChange={(v) => onChange("autoSlide", v)}
        ariaLabel={copy.auto.label}
      />
    </div>
  </div>
);
