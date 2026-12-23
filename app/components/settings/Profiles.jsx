/**
 * Profiles settings section: a basic list of the device's profiles.
 *
 * Each row shows the profile's tile and name, with a subtle marker on the one in
 * use. A primary Edit action opens the full editor (Studio); a "More actions"
 * menu holds Rename and Delete (delete confirms inline; the profile in use falls
 * back to Default). Profiles are created from a preset.
 *
 * @since 4.9.0
 */

import { useState } from 'react';
import {
  Pencil,
  PlusLg,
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
import { ProfileIcon, colorHex } from './profileVisuals';
import { SettingsSection } from '../ui/SettingsSection';
import { snackbar } from '../ui/Snackbar';
import { BUTTONS } from '../../constants/copy';
import { profiles as words } from './copy/profiles';

const { text } = words;

/**
 * Create-from-preset dialog: lists the built-in presets (profile tile, name and
 * a one-line summary). Clicking one creates the profile and closes the dialog.
 */
const CreateDialog = ({ isDark, onClose, onCreate }) => (
  <Modal onClose={onClose} ariaLabel={text.new.label} className="profiles-create-modal" style={{ width: 360, maxWidth: 'calc(100vw - 32px)' }}>
    <AddDialogHeader
      icon={<ProfilesIcon size={15} color="var(--w-accent-fg)" />}
      title={text.new.label}
      subtitle={text.new.subtitle}
      onClose={onClose}
    />
    <div className="settings-preset-list">
      {PRESET_IDS.map((key) => {
        const preset = PRESETS[key];
        if (!preset) return null;
        return (
          <Button
            key={key}
            variant="bare"
            className="settings-preset"
            onClick={() => onCreate(key)}
          >
            <ProfileTile icon={preset.icon} hex={colorHex(preset.color, isDark)} size="md" />
            <span className="settings-preset__text">
              <span className="settings-row__label">{preset.name}</span>
              <span className="w-row-meta">{text.presets[key]}</span>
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
    <Modal onClose={onClose} ariaLabel={text.rename.aria(profile.name)} className="profiles-rename-modal" style={{ width: 360, maxWidth: 'calc(100vw - 32px)' }}>
      <AddDialogHeader
        icon={<ProfileIcon name={profile.icon} size={15} color="var(--w-accent-fg)" />}
        title={text.rename.title}
        onClose={onClose}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '14px 16px 16px' }}>
        <Input
          pill
          autoFocus
          value={name}
          placeholder={text.name}
          aria-label={text.name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) commit();
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="ghost" onClick={onClose}>{BUTTONS.cancel}</Button>
          <Button variant="primary" onClick={commit} disabled={!name.trim()}>{BUTTONS.save}</Button>
        </div>
      </div>
    </Modal>
  );
};

/**
 * The Profiles settings section. Lists each profile with its tile and name, a
 * marker on the one in use, a primary Edit action and a "More actions" menu
 * (Rename / Delete). The built-in Default profile cannot be deleted.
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
    snackbar(text.strict.done);
  };

  return (
    <div className="settings-stack">
      {activeStrict && activeProfile && (
        <div className="um-dt__callout settings-strict">
          <div className="settings-strict__head">
            <LockFill size={14} className="um-dt__callout-icon" aria-hidden="true" />
            <span className="settings-row__label">{text.strict.on(activeProfile.name)}</span>
          </div>
          <Input
            pill
            value={disableWord}
            placeholder={text.strict.placeholder}
            aria-label={text.strict.aria}
            onChange={(e) => setDisableWord(e.target.value)}
          />
          <p className="um-dt__callout-text">{text.strict.how}</p>
          {disableWordMatches && (
            <HoldButton
              holdMs={60000}
              label={text.strict.holdAria}
              onComplete={handleDisableStrict}
            >
              {text.strict.hold}
            </HoldButton>
          )}
        </div>
      )}

      <SettingsSection>
        <p className="settings-intro">{text.intro}</p>
        {profiles.length === 0 ? (
          <EmptyState
            icon={<ProfilesIcon size={22} color="var(--w-ink-3)" />}
            title={text.empty.title}
            action={<Button onClick={() => setCreateOpen(true)}>{text.new.label}</Button>}
          />
        ) : (
          <div className="settings-profile-list">
            {profiles.map((profile) => {
              const isActive = profile.id === activeId;
              const isDefault = profile.id === DEFAULT_PROFILE_ID;
              return (
                <div
                  key={profile.id}
                  className={`group settings-profile-row${isActive ? ' settings-profile-row--active' : ''}`}
                >
                  <ProfileTile
                    icon={profile.icon}
                    hex={colorHex(profile.color, isDark)}
                    size="md"
                    active={isActive}
                    locked={profile.strict?.enabled === true}
                  />
                  <span className="settings-row__label settings-profile-row__name">{profile.name}</span>
                  {isActive && <span className="w-micro settings-tag">{text.inUse}</span>}
                  <RowActions
                    primary={{
                      label: text.edit.aria(profile.name),
                      icon: <Sliders size={13} />,
                      onClick: () => setEditTarget(profile.id),
                    }}
                    items={[
                      { label: text.rename.label, icon: <Pencil size={13} />, onSelect: () => openRename(profile) },
                      // A strict profile in use cannot be deleted: that would leave it.
                      ...(!isDefault && !(isActive && profile.strict?.enabled)
                        ? [
                            { divider: true },
                            {
                              content: (
                                <ConfirmButton
                                  role="menuitem"
                                  danger
                                  label={text.remove}
                                  onConfirm={() => deleteProfile(profile.id)}
                                  className="um-menu__item um-menu__item--danger"
                                  style={{ justifyContent: 'flex-start', width: '100%', gap: 8 }}
                                >
                                  <span className="um-menu__icon">
                                    <Trash size={13} />
                                  </span>
                                  <span className="um-menu__label-text">{text.remove}</span>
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

        {profiles.length > 0 && (
          <div>
            <Button variant="secondary" size="sm" onClick={() => setCreateOpen(true)}>
              <PlusLg size={10} aria-hidden="true" /> {text.new.label}
            </Button>
          </div>
        )}
      </SettingsSection>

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
