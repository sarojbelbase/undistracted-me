/**
 * The data half of the Accounts & data tab: sync, then backup and reset.
 *
 * Sync has no switch and no button: it runs by itself while the Google account
 * right above it is signed in.
 */

import { useState, useEffect, useRef } from 'react';
import { Upload, Download, ArrowCounterclockwise, ClockHistory } from '../../icons';
import { Button } from '../ui/Button';
import { ConfirmButton } from '../ui/ConfirmButton';
import { SettingsRow } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { SyncLine } from '../ui/SyncLine';
import { canAddProfiles, useActiveProfile } from '../../profiles/useProfilesStore';
import { useGoogleAccountStore } from '../../store/useGoogleAccountStore';
import { useSyncLine } from '../../sync/useSyncLine';
import { EarlierVersions } from './EarlierVersions';
import { exportSettings, importFromFile, resetSettings } from '../../widgets/settingsIO';
import { accounts } from './copy/accounts';
import { rowProps } from './copy/read';

const { rows, text } = accounts;

export const Data = () => {
  const [importOk, setImportOk] = useState(false);
  const [importError, setImportError] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const feedbackTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(feedbackTimerRef.current), []);

  const available = canAddProfiles();
  const synced = useActiveProfile().account !== null;
  const { state } = useSyncLine();
  const connected = useGoogleAccountStore((s) => s.connected);
  const connect = useGoogleAccountStore((s) => s.connect);
  const connecting = useGoogleAccountStore((s) => s.connecting);
  const needsSignIn = !connected || state === 'signed_out' || state === 'no_access';

  const handleImport = () => {
    setImportError(false);
    setImportOk(false);
    importFromFile((err) => {
      // Every way an import fails gets the same words: the file is no backup.
      if (err) {
        setImportError(true);
        feedbackTimerRef.current = setTimeout(() => setImportError(false), 4000);
      } else {
        setImportOk(true);
        feedbackTimerRef.current = setTimeout(() => setImportOk(false), 2500);
      }
    });
  };

  let importNote = rows.import.warning;
  if (importError) {
    importNote = <span role="alert" className="settings-row__error">{rows.import.failed}</span>;
  } else if (importOk) {
    importNote = <span role="status">{rows.import.done}</span>;
  }

  let syncIntro = rows.sync.webFact;
  if (available) syncIntro = synced ? rows.sync.onFact : rows.sync.offFact;

  return (
    <>
      {/* ── Sync ── */}
      <SettingsSection anchor="sync" title={rows.sync.label}>
        <p className="settings-intro">{syncIntro}</p>
        {available && synced && (
          <>
            <p className="settings-intro">{rows.sync.partFact}</p>
            <div className="settings-rows">
              <SettingsRow label={text.sync.label} description={<SyncLine />}>
                {needsSignIn && (
                  <Button variant="secondary" size="sm" onClick={connect} disabled={connecting}>
                    {text.sync.signIn}
                  </Button>
                )}
              </SettingsRow>
              <SettingsRow {...rowProps(rows, 'sync-versions')}>
                <Button variant="secondary" size="sm" onClick={() => setVersionsOpen(true)}>
                  <ClockHistory size={12} aria-hidden="true" />
                  {rows['sync-versions'].action}
                </Button>
              </SettingsRow>
            </div>
          </>
        )}
      </SettingsSection>

      {/* ── Backup and reset ── */}
      <SettingsSection title={text.backup}>
        <p className="settings-intro">{text.backupFact}</p>
        <div className="settings-rows">
          <SettingsRow {...rowProps(rows, 'export')}>
            <Button variant="secondary" size="sm" onClick={exportSettings}>
              <Download size={12} aria-hidden="true" />
              {rows.export.action}
            </Button>
          </SettingsRow>
          <SettingsRow anchor="import" label={rows.import.label} description={importNote}>
            <Button variant="secondary" size="sm" onClick={handleImport}>
              <Upload size={12} aria-hidden="true" />
              {rows.import.action}
            </Button>
          </SettingsRow>
          <SettingsRow {...rowProps(rows, 'reset-all')}>
            <ConfirmButton
              variant="danger"
              size="sm"
              danger
              timeout={4000}
              label={rows['reset-all'].label}
              onConfirm={resetSettings}
            >
              <ArrowCounterclockwise size={12} aria-hidden="true" />
              {rows['reset-all'].action}
            </ConfirmButton>
          </SettingsRow>
        </div>
      </SettingsSection>

      {versionsOpen && <EarlierVersions onClose={() => setVersionsOpen(false)} />}
    </>
  );
};
