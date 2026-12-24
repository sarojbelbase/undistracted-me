/** Name, color and icon of a profile: the same fields to add one and to edit it. */
import { CheckLg } from '../../icons';
import { ACCENT_COLORS } from '../../constants/accents';
import { MAX_NAME, PROFILE_COLORS, PROFILE_ICONS } from '../../profiles/registry';
import { Input } from '../ui/Input';
import { ProfileTile } from '../ui/ProfileTile';
import { SettingsField } from '../ui/SettingsSection';
import { TooltipBtn } from '../ui/TooltipBtn';
import { ProfileIcon, colorHex } from '../settings/profileVisuals';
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

export function ProfileFields({ look, onChange }) {
  const isDark = useIsDarkCanvas();
  const hex = colorHex(look.color, isDark);
  const pick = (patch) => onChange({ ...look, ...patch });

  return (
    <div className="profile-fields" style={{ '--profile': hex }}>
      <div className="profile-fields__name">
        <ProfileTile icon={look.icon} hex={hex} size="lg" active />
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
                className="settings-swatch"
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
          onKeyDown={(e) => onArrows(e, PROFILE_ICONS, look.icon, (icon) => pick({ icon }))}
        >
          {PROFILE_ICONS.map((icon) => {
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
                <ProfileIcon name={icon} size={16} color="currentColor" />
              </TooltipBtn>
            );
          })}
        </div>
      </SettingsField>
    </div>
  );
}
