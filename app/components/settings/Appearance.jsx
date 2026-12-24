/**
 * Appearance: Theme, Accent colour and Widget style settings.
 * Canvas mode: uses var(--card-*) / var(--w-*) CSS tokens only.
 *
 * Every entry is a shared <SettingsRow>: name + description on the left, the
 * control on the right (the `.sr` pattern from the settings design book).
 */

import { useState } from 'react';
import { CheckLg } from '../../icons';
import { useSettingsStore } from '../../store';
import { ACCENT_COLORS } from '../../theme';
import { APP_SETTINGS_DEFAULTS } from '../../constants/defaults';
import { ownFocusBg, sceneFor, withType } from '../../utilities/wallpaper';
import { TooltipBtn } from '../ui/TooltipBtn';
import { Toggle } from '../ui/Toggle';
import { SegmentedControl } from '../ui/SegmentedControl';
import { useAutoTheme } from '../../hooks/useAutoTheme';
import { CanvasBackgroundPicker } from './CanvasBackgroundPicker';
import { PalettePicker } from './PalettePicker';
import { paletteOf } from '../../theme/palettes';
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
  // Photos or Image link was chosen and none is picked yet: the background stays.
  const [asking, setAsking] = useState(null);
  const bgChoice = asking ?? (bgType === 'default' ? 'photo' : bgType);

  const chooseBg = (type) => {
    const next = withType(canvasBg ?? APP_SETTINGS_DEFAULTS.canvasBg, type);
    setAsking(next ? null : type);
    if (next) setCanvasBg(next);
  };
  const changeBg = (next) => {
    setAsking(null);
    setCanvasBg({ ...next, orbId: canvasBg?.orbId ?? null });
  };

  const focusBg = useSettingsStore((s) => s.focusBg);
  const setFocusBg = useSettingsStore((s) => s.setFocusBg);
  const sameInFocus = (focusBg?.type ?? 'same') === 'same';
  const isPicture = sceneFor({ canvasBg }, 'canvas').kind === 'image';
  const focusHint = sameInFocus ? (isPicture || bgType === 'theme' ? 'same' : 'photo') : 'own';
  const setSameInFocus = (same) =>
    setFocusBg(same ? { ...focusBg, type: 'same' } : ownFocusBg({ canvasBg, focusBg }));

  return (
    <div className="settings-stack">
      <div className="settings-rows">

        {/* ── Theme ── */}
        <SettingsRow {...rowProps(rows, 'theme', mode)}>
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
        <SettingsRow {...rowProps(rows, 'widget-style', cardStyle)}>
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
        <SettingsRow {...rowProps(rows, 'accent', bgType === 'theme' ? 'theme' : 'own')} className="settings-row--swatches">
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
        <SettingsRow {...rowProps(rows, 'background', bgType === 'default' ? 'photo' : bgType)}>
          <SegmentedControl
            inline
            size="sm"
            ariaLabel={rows.background.label}
            options={rows.background.options}
            value={bgChoice}
            onChange={chooseBg}
          />
        </SettingsRow>
        <SettingsRow {...rowProps(rows, 'background-focus', focusHint)}>
          <Toggle checked={sameInFocus} onChange={setSameInFocus} ariaLabel={rows['background-focus'].label} />
        </SettingsRow>
        {bgChoice === 'theme' && (
          <div className="settings-row-extra">
            <PalettePicker
              value={paletteOf(canvasBg)?.id}
              onChange={(palette) => setCanvasBg({ ...canvasBg, type: 'theme', palette })}
            />
          </div>
        )}
        {(bgChoice === 'photo' || bgChoice === 'custom') && (
          <div className="settings-row-extra">
            <CanvasBackgroundPicker type={bgChoice} value={canvasBg} onChange={changeBg} />
          </div>
        )}
      </div>
    </div>
  );
};
