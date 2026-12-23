/**
 * Step 4, Profiles: choose which profiles to add. Committed on Finish.
 *
 * The old step was a read-only list of three hard-coded rows with hard-coded hex
 * colours. This one is built from the real presets (createPresetProfile), so the
 * names, colours, icons and one-line summaries are the ones the person will
 * actually get, and a preset can never be described wrongly.
 *
 * Two deliberate rules:
 *   - Default is always there and is never shown as a choice.
 *   - Nothing is auto-activated. A blocking profile switching on during first run
 *     would be a surprise, so the subtitle says where the person switches.
 *
 * That "where" (the old tour never said it) used to be a drawing of the dock
 * under the list: a control that did nothing when pressed, and the reason this
 * step was taller than the others. The words carry it in the same one line.
 *
 * Presets that already exist (upgraders who made them in the Studio) show as
 * added and cannot be toggled, so the step stays truthful on re-runs.
 */
import { useMemo } from 'react';
import { Check2 } from '../../../icons';
import { ProfileTile } from '../../ui/ProfileTile';
import { PRESET_IDS, createPresetProfile } from '../../../profiles/defaults';
import { useProfilesStore } from '../../../profiles/useProfilesStore';
import { summarizeProfile } from '../../ProfileSwitcher/profileSummary';
import { resolveAccentHex } from '../../../constants/accents';
import { useIsDarkCanvas } from '../../../hooks/useProfileHex';
import { StepHeader } from '../StepHeader';
import { Button } from '../../ui/Button';

const PRESETS = PRESET_IDS.map((id) => ({ presetId: id, profile: createPresetProfile(id) }));

export function ProfilesStep({ selected, dispatch }) {
  const isDark = useIsDarkCanvas();
  const profiles = useProfilesStore((s) => s.profiles);
  const existing = useMemo(() => new Set(profiles.map((p) => p.id)), [profiles]);

  return (
    <div className="qt2-step">
      <StepHeader
        title="Pick your profiles"
        subtitle="Switch your whole setup from the top left: blocked sites, widgets and schedule."
      />

      <div className="qt2-list" role="group" aria-label="Profiles to add">
        {PRESETS.map(({ presetId, profile }) => {
          const already = existing.has(profile.id);
          const on = already || selected.has(presetId);
          const hex = resolveAccentHex(profile.color, isDark);
          return (
            <Button variant="bare"
              key={presetId}
              type="button"
              role="checkbox"
              aria-checked={on}
              aria-disabled={already || undefined}
              className="qt2-row"
              style={{ '--row': hex }}
              onClick={() => {
                if (!already) dispatch({ type: 'toggleProfile', preset: presetId });
              }}
            >
              <ProfileTile icon={profile.icon} hex={hex} size="md" active={on} />
              <span className="qt2-row__text">
                <span className="qt2-row__name">{profile.name}</span>
                <span className="qt2-row__sub">{already ? 'Already added' : summarizeProfile(profile)}</span>
              </span>
              <span className="qt2-check" aria-hidden="true">
                {on && <Check2 size={13} />}
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
