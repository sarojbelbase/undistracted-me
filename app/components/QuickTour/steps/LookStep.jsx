/**
 * Step 1, Look: pick an accent, a card style and a mode. Applied LIVE.
 *
 * This is the welcome step and the first decision in one: the person sees the
 * brand name and immediately changes something and the tour card itself (which
 * is built from the same tokens) re-themes as they choose. That is the whole
 * pitch of the accent system, shown rather than described.
 *
 * Why live and not committed on Finish: the look is the preview. It is also
 * trivially reversible in Settings > Appearance, and Skip keeps whatever is
 * showing, because the person already saw it.
 *
 * Accessibility: swatches are a radiogroup with roving tabindex and arrow keys;
 * the chosen name is announced through an aria-live line.
 */
import { useRef } from 'react';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { ACCENT_COLORS, resolveAccentHex } from '../../../constants/accents';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { STYLE_OPTIONS } from '../../ui/styleOptions';
import { useIsDarkCanvas } from '../../../hooks/useProfileHex';
import { StepHeader } from '../StepHeader';
import { Button } from '../../ui/Button';
import { Locked } from '../../ui/Locked';
import { appearance } from '../../settings/copy/appearance';

const MODES = [
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
  { label: 'Auto', value: 'auto' },
];

export function LookStep() {
  const accent = useSettingsStore((s) => s.accent);
  const setAccent = useSettingsStore((s) => s.setAccent);
  const mode = useSettingsStore((s) => s.mode);
  const setMode = useSettingsStore((s) => s.setMode);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const setCardStyle = useSettingsStore((s) => s.setCardStyle);
  const isDark = useIsDarkCanvas();

  const whyLocked = appearance.rows.accent.locked[cardStyle];

  const refs = useRef([]);

  const onSwatchKey = (e, i) => {
    const dir =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (i + dir + ACCENT_COLORS.length) % ACCENT_COLORS.length;
    setAccent(ACCENT_COLORS[next].name);
    refs.current[next]?.focus();
  };

  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  const day = now.toLocaleDateString([], { weekday: 'long' });

  return (
    <div className="qt2-step">
      <StepHeader
        title="Your new tab, undistracted."
        subtitle="Pick a look. You can change any of it later in Settings."
      />

      {/* A tiny widget that re-themes with every choice below. */}
      <div className="qt2-preview" aria-hidden="true">
        <div>
          <p className="qt2-preview__time">{time}</p>
          <p className="qt2-preview__date">{day}</p>
        </div>
        <span className="qt2-preview__chip">{accent}</span>
      </div>

      <div className="qt2-field">
        <p className="qt2-field__label" id="qt2-accent-label">
          Accent
        </p>
        <Locked when={Boolean(whyLocked)} name="Accent" why={whyLocked}>
          <div role="radiogroup" aria-labelledby="qt2-accent-label" className="qt2-swatches">
            {ACCENT_COLORS.map((c, i) => {
              const selected = c.name === accent;
              return (
                <Button variant="bare"
                  key={c.name}
                  ref={(el) => {
                    refs.current[i] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={c.name}
                  title={c.name}
                  tabIndex={selected ? 0 : -1}
                  className={`qt2-swatch ${selected ? 'is-selected' : ''}`}
                  style={{ '--swatch': resolveAccentHex(c.name, isDark) }}
                  onClick={() => setAccent(c.name)}
                  onKeyDown={(e) => onSwatchKey(e, i)}
                />
              );
            })}
          </div>
        </Locked>
        <p className="qt2-swatch-name" aria-live="polite">
          {accent}
        </p>
      </div>

      <div className="qt2-field qt2-field--split">
        <div>
          <p className="qt2-field__label">Widget style</p>
          <SegmentedControl ariaLabel="Card style" options={STYLE_OPTIONS} value={cardStyle} onChange={setCardStyle} size="md" />
        </div>
        <div>
          <p className="qt2-field__label">Theme</p>
          <SegmentedControl ariaLabel="Colour mode" options={MODES} value={mode} onChange={setMode} size="md" />
        </div>
      </div>
    </div>
  );
}
