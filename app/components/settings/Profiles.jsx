/**
 * Profiles settings section: a basic list of the device's profiles.
 *
 * Each row shows the profile's tile and name with a subtle Active marker on the
 * current profile. A primary Edit action opens the full editor (Studio); a
 * "More actions" menu holds Rename and Delete (delete confirms inline; the
 * active profile falls back to Default). Profiles are created from a preset.
 *
 * @since 4.9.0
 */

import { useState } from 'react';
import {
  Pencil,
  Trash,
  Sliders,
  LockFill,
} from '../../icons';
import { ProfilesIcon } from '../../assets/svg/ProfilesIcon';
import { useProfilesStore } from '../../profiles/useProfilesStore';
import { isActiveProfileStrict } from '../../profiles/strict';
import {
  DEFAULT_PROFILE_ID,
  PRESETS,
  PRESET_IDS,
} from '../../profiles/defaults';
import { useAutoTheme } from '../../hooks/useAutoTheme';
import { useSettingsStore } from '../../store/useSettingsStore';
import { Button } from '../ui/Button';
import { ConfirmButton } from '../ui/ConfirmButton';
import { EmptyState } from '../ui/EmptyState';
import { Input } from '../ui/Input';
import { HoldButton } from '../ui/HoldButton';
import { Modal } from '../ui/Modal';
import { RowActions } from '../ui/RowActions';
import { AddDialogHeader } from '../ui/AddDialogHeader';
import { ProfileStudio } from '../ProfileStudio';
import { ProfileTile } from '../ui/ProfileTile';
import { ProfileIcon, colorHex, SectionLabel } from './profileVisuals';
import { snackbar } from '../ui/Snackbar';

/**
 * One-line copy for each preset in the create dialog. UI-only: the profile
 * schema has no description field, so this never leaves this file.
 */
const PRESET_DESCRIPTIONS = {
  work: 'Blocks social sites. Pomodoro and tasks on, greeting off.',
  study: 'Blocks social sites. Search bar and tasks on, stock and spotify off.',
  personal: 'No blocks. Every panel on, greeting on.',
  research: 'No blocks. Occasion, stock and spotify off, world clocks off.',
  quiet: 'Quiet mode. Just the clock and date, look away on.',
};

/**
 * Create-from-preset dialog: lists the built-in presets (profile tile, name and
 * a one-line summary). Clicking one creates the profile and closes the dialog.
 */
const CreateDialog = ({ isDark, onClose, onCreate }) => (
  <Modal onClose={onClose} ariaLabel="New profile" className="profiles-create-modal" style={{ width: 360, maxWidth: 'calc(100vw - 32px)' }}>
    <AddDialogHeader
      icon={<ProfilesIcon size={15} color="var(--w-accent-fg)" />}
      title="New profile"
      subtitle="Start from a preset, then rename it later."
      onClose={onClose}
    />
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '14px 16px 16px' }}>
      {PRESET_IDS.map((key) => {
        const preset = PRESETS[key];
        if (!preset) return null;
        return (
          <Button
            key={key}
            variant="secondary"
            style={{
              width: '100%',
              height: 'auto',
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              justifyContent: 'flex-start',
              textAlign: 'left',
              whiteSpace: 'normal',
            }}
            onClick={() => onCreate(key)}
          >
            <ProfileTile icon={preset.icon} hex={colorHex(preset.color, isDark)} size="md" />
            <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{preset.name}</span>
              <span style={{ fontSize: 11, fontWeight: 400, lineHeight: 1.4, color: 'var(--w-ink-3)' }}>
                {PRESET_DESCRIPTIONS[key]}
              </span>
            </span>
          </Button>
        );
      })}
    </div>
  </Modal>
);

/**
 * Rename dialog: a single text input, saving via `updateProfile`. Inherits the
 * shared AddDialogHeader chrome (any add/edit dialog must use it).
 */
const RenameDialog = ({ profile, onClose, onSave }) => {
  const [name, setName] = useState(profile.name);

  const commit = () => {
    const trimmed = name.trim();
    if (trimmed) onSave(trimmed);
  };

  return (
    <Modal onClose={onClose} ariaLabel={`Rename ${profile.name}`} className="profiles-rename-modal" style={{ width: 360, maxWidth: 'calc(100vw - 32px)' }}>
      <AddDialogHeader
        icon={<ProfileIcon name={profile.icon} size={15} color="var(--w-accent-fg)" />}
        title="Rename profile"
        subtitle="Give this profile a clear name."
        onClose={onClose}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '14px 16px 16px' }}>
        <Input
          pill
          autoFocus
          value={name}
          placeholder="Profile name"
          aria-label="Profile name"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) commit();
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={commit} disabled={!name.trim()}>Save</Button>
        </div>
      </div>
    </Modal>
  );
};

/**
 * The Profiles settings section. Lists each profile with its tile and name, an
 * Active marker on the current profile, a primary Edit action and a
 * "More actions" menu (Rename / Delete). The built-in Default profile cannot
 * be deleted.
 */
export const Profiles = () => {
  const profiles = useProfilesStore((s) => s.profiles);
  const activeId = useProfilesStore((s) => s.activeId);
  const addProfile = useProfilesStore((s) => s.addProfile);
  const updateProfile = useProfilesStore((s) => s.updateProfile);
  const deleteProfile = useProfilesStore((s) => s.deleteProfile);

  const mode = useSettingsStore((s) => s.mode);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });
  const isDark = effectiveMode === 'dark';

  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [disableWord, setDisableWord] = useState('');
  const renameProfile = renameTarget
    ? profiles.find((p) => p.id === renameTarget) || null
    : null;
  const editProfile = editTarget
    ? profiles.find((p) => p.id === editTarget) || null
    : null;

  const activeProfile = profiles.find((p) => p.id === activeId) || null;
  const activeStrict = isActiveProfileStrict(activeId, profiles);
  const disableWordMatches = disableWord.trim().toUpperCase() === 'DISABLE';

  const openRename = (profile) => setRenameTarget(profile.id);
  const commitRename = (name) => {
    if (renameTarget) updateProfile(renameTarget, { name });
    setRenameTarget(null);
  };

  const handleDisableStrict = () => {
    if (!disableWordMatches) return;
    updateProfile(activeId, { strict: { enabled: false } });
    setDisableWord('');
    snackbar('Strict mode disabled.');
  };

  return (
    <div>
      {activeStrict && activeProfile && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            padding: '12px 14px',
            marginBottom: 16,
            background: 'color-mix(in srgb, var(--w-accent) 6%, transparent)',
            border: '1px solid color-mix(in srgb, var(--w-accent) 24%, transparent)',
            borderRadius: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <LockFill size={14} style={{ color: 'var(--w-accent)', flexShrink: 0 }} />
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--w-ink-1)' }}>
              Strict mode is on for {activeProfile.name}
            </span>
          </div>
          <Input
            pill
            value={disableWord}
            placeholder="Type DISABLE"
            aria-label="Type DISABLE to turn off strict mode"
            onChange={(e) => setDisableWord(e.target.value)}
          />
          <p style={{ fontSize: 12, color: 'var(--w-ink-2)', margin: 0 }}>
            Type DISABLE, then hold the button to turn it off.
          </p>
          {disableWordMatches && (
            <HoldButton
              holdMs={60000}
              label="Hold for 60 seconds to disable strict mode"
              onComplete={handleDisableStrict}
            >
              Hold to disable strict mode
            </HoldButton>
          )}
        </div>
      )}

      <SectionLabel>Your profiles</SectionLabel>

      {profiles.length === 0 ? (
        <EmptyState
          icon={<ProfilesIcon size={22} color="var(--w-ink-3)" />}
          title="No profiles"
          text="Create a profile to tailor your canvas."
          action={<Button onClick={() => setCreateOpen(true)}>New profile</Button>}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {profiles.map((profile) => {
            const isActive = profile.id === activeId;
            const isDefault = profile.id === DEFAULT_PROFILE_ID;
            return (
              <div
                key={profile.id}
                className="group"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  background: isActive
                    ? 'color-mix(in srgb, var(--w-accent) 6%, transparent)'
                    : 'var(--panel-bg)',
                  border: `1px solid ${
                    isActive
                      ? 'color-mix(in srgb, var(--w-accent) 24%, transparent)'
                      : 'var(--card-border)'
                  }`,
                  borderRadius: 12,
                }}
              >
                <ProfileTile
                  icon={profile.icon}
                  hex={colorHex(profile.color, isDark)}
                  size="md"
                  active={isActive}
                  locked={profile.strict?.enabled === true}
                />
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--w-ink-1)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {profile.name}
                </span>
                {isActive && (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                      color: 'var(--w-accent)',
                      flexShrink: 0,
                    }}
                  >
                    Active
                  </span>
                )}
                <RowActions
                  primary={{
                    label: `Edit ${profile.name}`,
                    icon: <Sliders size={13} />,
                    onClick: () => setEditTarget(profile.id),
                  }}
                  items={[
                    { label: 'Rename', icon: <Pencil size={13} />, onSelect: () => openRename(profile) },
                    ...(!isDefault
                      ? [
                          { divider: true },
                          {
                            content: (
                              <ConfirmButton
                                role="menuitem"
                                danger
                                label="Delete"
                                onConfirm={() => deleteProfile(profile.id)}
                                className="um-menu__item um-menu__item--danger"
                                style={{ justifyContent: 'flex-start', width: '100%', gap: 8 }}
                              >
                                <span className="um-menu__icon">
                                  <Trash size={13} />
                                </span>
                                <span className="um-menu__label-text">Delete</span>
                              </ConfirmButton>
                            ),
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            );
          })}
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        <Button variant="secondary" onClick={() => setCreateOpen(true)}>
          New profile
        </Button>
      </div>

      {createOpen && (
        <CreateDialog
          isDark={isDark}
          onClose={() => setCreateOpen(false)}
          onCreate={(key) => {
            addProfile(key);
            setCreateOpen(false);
          }}
        />
      )}

      {renameProfile && (
        <RenameDialog
          profile={renameProfile}
          onClose={() => setRenameTarget(null)}
          onSave={commitRename}
        />
      )}

      {editProfile && (
        <ProfileStudio profile={editProfile} onClose={() => setEditTarget(null)} />
      )}
    </div>
  );
};
