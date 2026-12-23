/**
 * Appearance: Theme, Accent colour and Widget style settings.
 * Canvas mode: uses var(--card-*) / var(--w-*) CSS tokens only.
 *
 * Every entry is a shared <SettingsRow>: name + description on the left, the
 * control on the right (the `.sr` pattern from the settings design book).
 */

import { CheckLg } from '../../icons';
import { useSettingsStore } from '../../store';
import { ACCENT_COLORS } from '../../theme';
import { APP_SETTINGS_DEFAULTS } from '../../constants/defaults';
import { TooltipBtn } from '../ui/TooltipBtn';
import { SegmentedControl } from '../ui/SegmentedControl';
import { useAutoTheme } from '../../hooks/useAutoTheme';
import { CanvasBackgroundPicker } from './CanvasBackgroundPicker';
import { SettingsRow } from '../ui/SettingsRow';
import { appearance } from './copy/appearance';
import { rowProps } from './copy/read';

const { rows } = appearance;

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

  // Canonical auto-mode resolution: resolves 'auto' to the effective light/dark
  // so the accent swatches use the correct tone even during the day. Reads only
  // (`apply: false`); App.jsx is the single place that applies the theme.
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });

  const bgType = canvasBg?.type ?? APP_SETTINGS_DEFAULTS.canvasBg.type;

  // Preserve the full canvasBg shape (url/photoId/color/orbId) across mode
  // switches so a chosen photo or custom URL survives a temporary flip to
  // Solid/Motion and back.
  const setType = (type) =>
    setCanvasBg({ ...(canvasBg ?? APP_SETTINGS_DEFAULTS.canvasBg), type });

  return (
    <div className="settings-stack">
      <div className="settings-rows">

        {/* ── Theme ── */}
        <SettingsRow {...rowProps(rows, 'theme')}>
          <SegmentedControl
            inline
            size="sm"
            ariaLabel={rows.theme.label}
            options={rows.theme.options}
            value={mode}
            onChange={setMode}
          />
        </SettingsRow>

        {/* ── Widget style ── */}
        <SettingsRow {...rowProps(rows, 'widget-style')}>
          <SegmentedControl
            inline
            size="sm"
            ariaLabel={rows['widget-style'].label}
            options={rows['widget-style'].options}
            value={cardStyle}
            onChange={setCardStyle}
          />
        </SettingsRow>

        {/* ── Accent ── */}
        <SettingsRow {...rowProps(rows, 'accent')} className="settings-row--swatches">
          <div role="radiogroup" aria-label={rows.accent.label} className="settings-swatches">
            {ACCENT_COLORS.map(color => {
              const isDarkMode = effectiveMode === 'dark';
              const swatchHex = isDarkMode ? (color.darkHex ?? color.hex) : color.hex;
              const selected = accent === color.name;
              return (
                <TooltipBtn
                  key={color.name}
                  tooltip={color.name}
                  role="radio"
                  aria-checked={selected}
                  aria-label={color.name}
                  className="settings-swatch"
                  style={{ backgroundColor: swatchHex }}
                  onClick={() => setAccent(color.name)}
                >
                  {selected && <CheckLg size={12} style={{ color: isDarkMode ? (color.darkFg ?? color.fg) : color.fg }} />}
                </TooltipBtn>
              );
            })}
          </div>
        </SettingsRow>

        {/* ── Background ── */}
        <SettingsRow {...rowProps(rows, 'background')}>
          <SegmentedControl
            inline
            size="sm"
            ariaLabel={rows.background.label}
            options={rows.background.options}
            value={bgType === 'default' ? 'photo' : bgType}
            onChange={setType}
          />
        </SettingsRow>
        {(bgType === 'photo' || bgType === 'custom' || bgType === 'default') && (
          <div className="settings-row-extra">
            <CanvasBackgroundPicker
              type={bgType === 'custom' ? 'custom' : 'photo'}
              value={canvasBg}
              onChange={setCanvasBg}
              showDefaultTile={bgType !== 'custom'}
              onApplyDefault={() =>
                setCanvasBg({ ...(canvasBg ?? APP_SETTINGS_DEFAULTS.canvasBg), type: 'default' })
              }
            />
          </div>
        )}

      </div>
    </div>
  );
};
