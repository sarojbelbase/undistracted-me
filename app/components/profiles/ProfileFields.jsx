/** Name, color and icon of a profile: the same fields to add one and to edit it. */
import { CheckLg } from '../../icons';
import { ACCENT_COLORS } from '../../constants/accents';
import { MAX_NAME, PROFILE_COLORS, PROFILE_ICONS } from '../../profiles/registry';
import { Input } from '../ui/Input';
import { ProfileMark } from '../ui/ProfileMark';
import { SettingsField } from '../ui/SettingsSection';
import { TooltipBtn } from '../ui/TooltipBtn';
import { colorHex } from '../settings/profileVisuals';
import { profiles as words } from '../settings/copy/profiles';
import { useIsDarkCanvas } from '../../hooks/useProfileHex';

const { text } = words;
const COLORS = ACCENT_COLORS.filter((c) => PROFILE_COLORS.includes(c.name));

/** Arrow keys move through a radio group, as they do in a native one. */
function onArrows(e, values, value, onPick) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const next = (values.indexOf(value) + step + values.length) % values.length;
  onPick(values[next]);
  e.currentTarget.querySelectorAll('[role="radio"]')[next]?.focus();
}

const GLYPHS = PROFILE_ICONS.filter((icon) => icon !== 'picture');

/** `account` is whose picture can be picked, or null. */
export function ProfileFields({ look, account = null, onChange }) {
  const isDark = useIsDarkCanvas();
  const hex = colorHex(look.color, isDark);
  const pick = (patch) => onChange({ ...look, ...patch });
  const picture = account?.picture ?? null;
  // Kept while it is picked, so the row always has a checked choice to focus.
  const icons = picture || look.icon === 'picture' ? ['picture', ...GLYPHS] : GLYPHS;

  return (
    <div className="profile-fields" style={{ '--profile': hex }}>
      <div className="profile-fields__name">
        <ProfileMark icon={look.icon} picture={picture} hex={hex} size="lg" />
        <SettingsField label={text.name}>
          <Input
            pill
            autoFocus
            value={look.name}
            maxLength={MAX_NAME}
            placeholder={text.namePlaceholder}
            aria-label={text.name}
            onChange={(e) => pick({ name: e.target.value })}
          />
        </SettingsField>
      </div>
      <SettingsField label={text.color}>
        <div
          role="radiogroup"
          aria-label={text.color}
          className="profile-fields__row"
          onKeyDown={(e) => onArrows(e, PROFILE_COLORS, look.color, (color) => pick({ color }))}
        >
          {COLORS.map((c) => {
            const selected = look.color === c.name;
            return (
              <TooltipBtn
                key={c.name}
                tooltip={c.name}
                role="radio"
                aria-checked={selected}
                aria-label={c.name}
                tabIndex={selected ? 0 : -1}
                className="um-swatch"
                style={{ backgroundColor: colorHex(c.name, isDark) }}
                onClick={() => pick({ color: c.name })}
              >
                {selected && <CheckLg size={12} style={{ color: isDark ? (c.darkFg ?? c.fg) : c.fg }} />}
              </TooltipBtn>
            );
          })}
        </div>
      </SettingsField>
      <SettingsField label={text.icon}>
        <div
          role="radiogroup"
          aria-label={text.icon}
          className="profile-fields__row"
          onKeyDown={(e) => onArrows(e, icons, look.icon, (icon) => pick({ icon }))}
        >
          {icons.map((icon) => {
            const selected = look.icon === icon;
            return (
              <TooltipBtn
                key={icon}
                tooltip={text.icons[icon]}
                role="radio"
                aria-checked={selected}
                aria-label={text.icons[icon]}
                tabIndex={selected ? 0 : -1}
                className="profile-icon-pick"
                onClick={() => pick({ icon })}
              >
                <ProfileMark icon={icon} picture={picture} hex="currentColor" size="md" />
              </TooltipBtn>
            );
          })}
        </div>
      </SettingsField>
    </div>
  );
}
