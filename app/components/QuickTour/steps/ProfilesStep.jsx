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
 *     would be a surprise; the preview below says the person switches from the
 *     dock themselves.
 *
 * DockPreview mirrors the real ModeDock (same classes, same ProfileTile) and
 * updates to the first chosen profile. It teaches WHERE the switcher lives at the
 * moment the person decides to want one, which is the discoverability gap the
 * old tour left open.
 *
 * Presets that already exist (upgraders who made them in the Studio) show as
 * added and cannot be toggled, so the step stays truthful on re-runs.
 */
import { useMemo } from 'react';
import { Check2, ChevronDown } from '../../../icons';
import { BullseyeFillIcon } from '../../../assets/svg/BullseyeFillIcon';
import { NoteJournalIcon } from '../../../assets/svg/NoteJournalIcon';
import { ProfileTile } from '../../ui/ProfileTile';
import { PRESET_IDS, createDefaultProfile, createPresetProfile } from '../../../profiles/defaults';
import { useProfilesStore } from '../../../profiles/useProfilesStore';
import { summarizeProfile } from '../../ProfileSwitcher/profileSummary';
import { resolveAccentHex } from '../../../constants/accents';
import { useIsDarkCanvas } from '../../../hooks/useProfileHex';
import { StepHeader } from '../StepHeader';
import { Button } from '../../ui/Button';

const PRESETS = PRESET_IDS.map((id) => ({ presetId: id, profile: createPresetProfile(id) }));

function DockPreview({ profile, hex }) {
  return (
    <div className="qt2-dockpreview" aria-hidden="true">
      <div className="um-dock um-dock--static">
        <span className="um-dock__static">
          <BullseyeFillIcon size={14} />
        </span>
        <span className="um-dock__rule" />
        <span className="um-dock__static">
          <NoteJournalIcon size={14} color="currentColor" />
        </span>
        <span className="um-dock__rule" />
        <span className="um-dock__profile" style={{ '--profile': hex }}>
          <ProfileTile key={profile.id} icon={profile.icon} hex={hex} size="sm" active className="um-tile--pop" />
          <span className="um-dock__name">{profile.name}</span>
          <ChevronDown size={9} className="um-dock__chev" />
        </span>
      </div>
      <p className="qt2-dockpreview__cap">This is your switcher, at the top left of the canvas.</p>
    </div>
  );
}

export function ProfilesStep({ selected, dispatch }) {
  const isDark = useIsDarkCanvas();
  const profiles = useProfilesStore((s) => s.profiles);
  const existing = useMemo(() => new Set(profiles.map((p) => p.id)), [profiles]);
  const fallback = useMemo(createDefaultProfile, []);

  // Preview the first preset the person chose, else the Default they have today.
  const first = PRESETS.find((p) => selected.has(p.presetId) || existing.has(p.profile.id));
  const previewProfile = first?.profile ?? fallback;
  const previewHex = resolveAccentHex(previewProfile.color, isDark);

  return (
    <div className="qt2-step">
      <StepHeader
        title="Pick your profiles"
        subtitle="A profile switches your whole setup in one tap: blocked sites, widgets and schedule."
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

      <DockPreview profile={previewProfile} hex={previewHex} />
    </div>
  );
}
