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
import { SettingsRow } from '../ui/SettingsRow';
import { appearance } from './copy/appearance';
import { rowProps } from './copy/read';
import { useSettingsLock } from './settingsLock';

const { rows } = appearance;

const accents = (isDark) => ACCENT_COLORS.map((c) => ({
  id: c.name,
  name: c.name,
  hex: isDark ? (c.darkHex ?? c.hex) : c.hex,
  ink: isDark ? (c.darkFg ?? c.fg) : c.fg,
}));
const ACCENTS = { light: accents(false), dark: accents(true) };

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
  const canvasBg = useSettingsStore((s) => s.canvasBg);
  const setCanvasBg = useSettingsStore((s) => s.setCanvasBg);

  // A style with colors of its own decides about the accent, and Solid about the
  // background too. Both keep what was picked for the day another style is on.
  const lock = useSettingsLock();
  const solid = cardStyle === 'solid';
  const ownAccent = solid || cardStyle === 'retro';

  // Canonical auto-mode resolution: resolves 'auto' to the effective light/dark
  // so the accent swatches use the correct tone even during the day. Reads only
  // (`apply: false`); App.jsx is the single place that applies the theme.
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });

  const bgType = canvasBg?.type ?? APP_SETTINGS_DEFAULTS.canvasBg.type;
  // Photos or Image link was chosen and none is picked yet: the background stays.
  const [asking, setAsking] = useState(null);
  const bgChoice = asking ?? (bgType === 'default' ? 'photo' : bgType);

  let bgHint = bgChoice;
  if (solid) bgHint = 'palette';
  else if (cardStyle === 'retro' && bgChoice === 'solid') bgHint = 'retro';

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
  // Retro and Solid have a plain ground for Focus Mode too, the others show a photo there.
  const plainToo = cardStyle === 'retro' || solid;
  const focusHint = sameInFocus || solid ? (isPicture || plainToo ? 'same' : 'photo') : 'own';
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
        {solid && (
          <div className="settings-row-extra">
            <PalettePicker value={palette} onChange={setPalette} />
          </div>
        )}
        <SettingsRow
          {...rowProps(rows, 'accent')}
          className="settings-row--swatches"
          locked={ownAccent && lock(rows.accent, cardStyle)}
        >
          <ColorSwatches ariaLabel={rows.accent.label} colors={ACCENTS[effectiveMode === 'dark' ? 'dark' : 'light']} value={accent} onChange={setAccent} />
        </SettingsRow>

        {/* ── Background. Solid is its own, everywhere. ── */}
        <SettingsRow
          {...rowProps(rows, 'background', bgHint)}
          locked={solid && lock(rows.background)}
        >
          <SegmentedControl
            inline
            size="sm"
            ariaLabel={rows.background.label}
            options={rows.background.options}
            value={bgChoice}
            onChange={chooseBg}
          />
        </SettingsRow>
        <SettingsRow {...rowProps(rows, 'background-focus', focusHint)} locked={solid && lock(rows['background-focus'])}>
          <Toggle checked={sameInFocus} onChange={setSameInFocus} ariaLabel={rows['background-focus'].label} />
        </SettingsRow>
        {!solid && (bgChoice === 'photo' || bgChoice === 'custom') && (
          <div className="settings-row-extra">
            <CanvasBackgroundPicker type={bgChoice} value={canvasBg} onChange={changeBg} />
          </div>
        )}
      </div>
    </div>
  );
};
