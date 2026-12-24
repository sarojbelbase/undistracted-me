/**
 * Appearance: Theme, Accent colour and Widget style settings.
 * Canvas mode: uses var(--card-*) / var(--w-*) CSS tokens only.
 *
 * Every entry is a shared <SettingsRow>: name + description on the left, the
 * control on the right (the `.sr` pattern from the settings design book).
 */

import { useState } from 'react';
import { useSettingsStore } from '../../store';
import { ACCENT_COLORS } from '../../constants/accents';
import { APP_SETTINGS_DEFAULTS } from '../../constants/defaults';
import { ownFocusBg, sceneFor, withType } from '../../utilities/wallpaper';
import { ColorSwatches } from '../ui/ColorSwatches';
import { STYLE_OPTIONS } from '../ui/styleOptions';
import { Toggle } from '../ui/Toggle';
import { SegmentedControl } from '../ui/SegmentedControl';
import { useAutoTheme } from '../../hooks/useAutoTheme';
import { CanvasBackgroundPicker } from './CanvasBackgroundPicker';
import { PalettePicker } from './PalettePicker';
import { RETRO_COLORS, retroInk } from '../../theme/retro';
import { SettingsRow } from '../ui/SettingsRow';
import { appearance } from './copy/appearance';
import { rowProps } from './copy/read';

const { rows } = appearance;

const accents = (isDark) => ACCENT_COLORS.map((c) => ({
  id: c.name,
  name: c.name,
  hex: isDark ? (c.darkHex ?? c.hex) : c.hex,
  ink: isDark ? (c.darkFg ?? c.fg) : c.fg,
}));
const ACCENTS = { light: accents(false), dark: accents(true) };
const HIGHLIGHTS = RETRO_COLORS.map((c) => ({ ...c, ink: retroInk(c.hex) }));

export const Appearance = () => {
  // Narrow selectors: avoid re-rendering the whole panel on any single change.
  const mode = useSettingsStore((s) => s.mode);
  const setMode = useSettingsStore((s) => s.setMode);
  const accent = useSettingsStore((s) => s.accent);
  const setAccent = useSettingsStore((s) => s.setAccent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const setCardStyle = useSettingsStore((s) => s.setCardStyle);
  const palette = useSettingsStore((s) => s.palette);
  const setPalette = useSettingsStore((s) => s.setPalette);
  const retroAccent = useSettingsStore((s) => s.retroAccent);
  const setRetroAccent = useSettingsStore((s) => s.setRetroAccent);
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
  // Retro has a plain ground for Focus Mode too, the others show a photo there.
  const focusHint = sameInFocus ? (isPicture || cardStyle === 'retro' ? 'same' : 'photo') : 'own';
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

        {/* ── Widget style, and the colors that belong to it ── */}
        <SettingsRow {...rowProps(rows, 'widget-style', cardStyle)}>
          <SegmentedControl
            inline
            size="sm"
            ariaLabel={rows['widget-style'].label}
            options={STYLE_OPTIONS}
            value={cardStyle}
            onChange={setCardStyle}
          />
        </SettingsRow>
        {cardStyle === 'solid' && (
          <div className="settings-row-extra">
            <PalettePicker value={palette} onChange={setPalette} />
          </div>
        )}
        {cardStyle === 'retro' && (
          <SettingsRow {...rowProps(rows, 'highlight')} className="settings-row--swatches">
            <ColorSwatches ariaLabel={rows.highlight.label} colors={HIGHLIGHTS} value={retroAccent} onChange={setRetroAccent} />
          </SettingsRow>
        )}
        {(cardStyle === 'paper' || cardStyle === 'glass') && (
          <SettingsRow {...rowProps(rows, 'accent')} className="settings-row--swatches">
            <ColorSwatches ariaLabel={rows.accent.label} colors={ACCENTS[effectiveMode === 'dark' ? 'dark' : 'light']} value={accent} onChange={setAccent} />
          </SettingsRow>
        )}

        {/* ── Background. Solid is its own, everywhere. ── */}
        {cardStyle !== 'solid' && (
          <>
            <SettingsRow {...rowProps(rows, 'background', cardStyle === 'retro' && bgChoice === 'solid' ? 'retro' : bgChoice)}>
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
            {(bgChoice === 'photo' || bgChoice === 'custom') && (
              <div className="settings-row-extra">
                <CanvasBackgroundPicker type={bgChoice} value={canvasBg} onChange={changeBg} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
