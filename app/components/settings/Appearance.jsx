/**
 * Appearance: Theme, Accent colour and Widget Style settings.
 * Canvas mode: uses var(--card-*) / var(--w-*) CSS tokens only.
 *
 * Every entry is a shared <SettingsRow>: name + description on the left, the
 * control on the right (the `.sr` pattern from the settings design book).
 */

import { CheckLg } from 'react-bootstrap-icons';
import { useSettingsStore } from '../../store';
import { ACCENT_COLORS } from '../../theme';
import { CARD_STYLES } from '../../constants/cardStyles';
import { APP_SETTINGS_DEFAULTS } from '../../constants/defaults';
import { TooltipBtn } from '../ui/TooltipBtn';
import { SegmentedControl } from '../ui/SegmentedControl';
import { useAutoTheme } from '../../hooks/useAutoTheme';
import { CanvasBackgroundPicker } from './CanvasBackgroundPicker';
import { Toggle } from '../ui/Toggle';
import { SettingsRow } from '../ui/SettingsRow';
import { Button } from '../ui/Button';
import { useNotchHiddenHosts } from '../../hooks/useNotchHiddenHosts';

const THEME_OPTIONS = [
  { label: 'Light', value: 'light' },
  { label: 'Auto', value: 'auto' },
  { label: 'Dark', value: 'dark' },
];

// Static option lists: built once at module scope rather than recreated on
// every render of the panel.
const BACKGROUND_OPTIONS = [
  { id: 'solid', label: 'Solid' },
  { id: 'orb', label: 'Motion' },
  { id: 'photo', label: 'Photos' },
  { id: 'custom', label: 'Custom URL' },
];
const BACKGROUND_SEGMENT_OPTIONS = BACKGROUND_OPTIONS.map(({ id, label }) => ({ label, value: id }));
const CARD_STYLE_OPTIONS = CARD_STYLES.map(({ id, label }) => ({ label, value: id }));
const NOTCH_POSITION_OPTIONS = [
  { label: 'Top', value: 'top' },
  { label: 'Bottom', value: 'bottom' },
];

export const Appearance = () => {
  // Narrow selectors: avoid re-rendering the whole panel on any single change.
  const mode = useSettingsStore((s) => s.mode);
  const setMode = useSettingsStore((s) => s.setMode);
  const accent = useSettingsStore((s) => s.accent);
  const setAccent = useSettingsStore((s) => s.setAccent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const setCardStyle = useSettingsStore((s) => s.setCardStyle);
  const canvasBg = useSettingsStore((s) => s.canvasBg);
  const setCanvasBg = useSettingsStore((s) => s.setCanvasBg);
  const widgetDim = useSettingsStore((s) => s.widgetDim);
  const setWidgetDim = useSettingsStore((s) => s.setWidgetDim);
  const notchEnabled = useSettingsStore((s) => s.notchEnabled);
  const setNotchEnabled = useSettingsStore((s) => s.setNotchEnabled);
  const notchPosition = useSettingsStore((s) => s.notchPosition);
  const setNotchPosition = useSettingsStore((s) => s.setNotchPosition);
  const { hosts: notchHiddenHosts, clear: clearNotchHiddenHosts } = useNotchHiddenHosts();

  // Canonical auto-mode resolution: resolves 'auto' to the effective light/dark
  // so the accent swatches use the correct tone even during the day. Reads only
  // (`apply: false`); App.jsx is the single place that applies the theme.
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });

  const bgType = canvasBg?.type ?? APP_SETTINGS_DEFAULTS.canvasBg.type;
  const cardStyleHint = CARD_STYLES.find((s) => s.id === cardStyle)?.hint;

  // Preserve the full canvasBg shape (url/photoId/color/orbId) across mode
  // switches so a chosen photo or custom URL survives a temporary flip to
  // Solid/Motion and back.
  const setType = (type) =>
    setCanvasBg({ ...(canvasBg ?? APP_SETTINGS_DEFAULTS.canvasBg), type });

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>

      {/* ── Theme ── */}
      <SettingsRow
        label="Theme"
        description="How bright the dashboard is. Auto follows sunrise and sunset."
      >
        <SegmentedControl
          inline
          size="sm"
          ariaLabel="Theme"
          options={THEME_OPTIONS}
          value={mode}
          onChange={setMode}
        />
      </SettingsRow>

      {/* ── Widget Style ── */}
      <SettingsRow label="Widget Style" description={cardStyleHint}>
        <SegmentedControl
          inline
          size="sm"
          ariaLabel="Widget Style"
          options={CARD_STYLE_OPTIONS}
          value={cardStyle}
          onChange={setCardStyle}
        />
      </SettingsRow>

      {/* ── Widget Focus ── */}
      <SettingsRow
        label="Dim widgets"
        description="Fade into the background until you hover over them"
      >
        <Toggle checked={widgetDim} onChange={setWidgetDim} ariaLabel="Dim widgets" />
      </SettingsRow>

      {/* ── Accent ── */}
      <SettingsRow
        label="Accent"
        description="Used for buttons, links and active states"
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
          {ACCENT_COLORS.map(color => {
            const isDarkMode = effectiveMode === 'dark';
            const swatchHex = isDarkMode ? (color.darkHex ?? color.hex) : color.hex;
            const selected = accent === color.name;
            return (
              <TooltipBtn
                key={color.name}
                tooltip={color.name}
                onClick={() => setAccent(color.name)}
                style={{
                  width: 27, height: 27, borderRadius: '50%', border: 'none', padding: 0,
                  backgroundColor: swatchHex,
                  boxShadow: selected ? 'inset 0 0 0 99px rgba(0,0,0,0.22)' : 'none',
                  cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.15s ease',
                  flexShrink: 0,
                }}
              >
                {selected && <CheckLg size={12} style={{ color: isDarkMode ? (color.darkFg ?? color.fg) : color.fg }} />}
              </TooltipBtn>
            );
          })}
        </div>
      </SettingsRow>

      {/* ── Background ── */}
      <SettingsRow
        label="Background"
        description="What fills the canvas behind your widgets"
      >
        <SegmentedControl
          inline
          size="sm"
          ariaLabel="Background"
          options={BACKGROUND_SEGMENT_OPTIONS}
          value={bgType}
          onChange={setType}
        />
      </SettingsRow>
      {(bgType === 'photo' || bgType === 'custom') && (
        <div style={{ padding: '12px 0 4px' }}>
          <CanvasBackgroundPicker type={bgType} value={canvasBg} onChange={setCanvasBg} />
        </div>
      )}

      {/* ── Notch ── */}
      <SettingsRow
        label="Notch"
        description="A slim dock on every website with your profile, quick sites and save and watch buttons"
      >
        <Toggle checked={notchEnabled} onChange={setNotchEnabled} ariaLabel="Notch" />
      </SettingsRow>
      {notchEnabled && (
        <SettingsRow
          label="Notch position"
          description="Where the notch sits on the page"
        >
          <SegmentedControl
            inline
            size="sm"
            ariaLabel="Notch position"
            options={NOTCH_POSITION_OPTIONS}
            value={notchPosition}
            onChange={setNotchPosition}
          />
        </SettingsRow>
      )}
      {notchEnabled && notchHiddenHosts.length > 0 && (
        <SettingsRow
          label="Hidden on"
          description="Sites where you hid the notch"
        >
          <Button
            variant="secondary"
            size="sm"
            onClick={clearNotchHiddenHosts}
          >
            {`Show on all sites (${notchHiddenHosts.length})`}
          </Button>
        </SettingsRow>
      )}

    </div>
  );
};
