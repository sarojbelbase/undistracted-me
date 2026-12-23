/**
 * The data half of the Accounts & data tab: sync, then backup and reset.
 *
 * Sync has no switch of its own: it runs through the Google account right above
 * it, so signed out it only says so.
 */

import { useState, useEffect, useRef } from 'react';
import { Upload, Download, ArrowCounterclockwise, ArrowRepeat, ArrowClockwise, CheckCircleFill } from '../../icons';
import { Button } from '../ui/Button';
import { ConfirmButton } from '../ui/ConfirmButton';
import { SyncStatusBadge } from '../ui/SyncStatusBadge';
import { SyncConflictDialog } from '../ui/SyncConflictDialog';
import { Toggle } from '../ui/Toggle';
import { SettingsRow } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { useSettingsStore } from '../../store/useSettingsStore';
import syncTransport from '../../utilities/syncTransport';
import syncEngine from '../../utilities/syncEngineFacade';
import { exportSettings, importFromFile, resetSettings } from '../../widgets/settingsIO';
import { accounts } from './copy/accounts';
import { rowProps } from './copy/read';

const { rows, text } = accounts;
const { status } = text;

export const Data = () => {
  const [importOk, setImportOk] = useState(false);
  const [importError, setImportError] = useState(false);
  const syncNotes = useSettingsStore((s) => s.syncNotes);
  const setSyncNotes = useSettingsStore((s) => s.setSyncNotes);
  const syncPocket = useSettingsStore((s) => s.syncPocket);
  const setSyncPocket = useSettingsStore((s) => s.setSyncPocket);

  // ── Sync state ─────────────────────────────────────────────────────
  const [syncConnected, setSyncConnected] = useState(() => syncTransport.isConnected());
  // Sync runs only inside the extension: its Drive appDataFolder backend needs
  // the `drive.appdata` scope, which Google won't grant to web apps. Constant for
  // the page's lifetime, so read it once instead of holding it in state.
  const syncAvailable = syncEngine.getSyncStatus().available;

  // Keep the connection state fresh. A Google sign-in/out happens in the row
  // above *after* this component mounts, so a one-time read would leave stale
  // sync controls. React to the `google_account_changed` event that
  // useGoogleAccountStore dispatches on connect/disconnect.
  useEffect(() => {
    const refresh = () => setSyncConnected(syncTransport.isConnected());
    refresh();
    globalThis.addEventListener('google_account_changed', refresh);
    return () => globalThis.removeEventListener('google_account_changed', refresh);
  }, []);
  const [syncing, setSyncing] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const [alreadySynced, setAlreadySynced] = useState(false);
  const [syncHint, setSyncHint] = useState(null);
  const [conflict, setConflict] = useState(null);
  const feedbackTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(feedbackTimerRef.current), []);

  // Surface a pending divergence (e.g. detected on app load) as soon as it's
  // known, and again whenever the engine reports a conflict event.
  useEffect(() => {
    const check = () => {
      const pending = syncEngine.getSyncStatus().pendingConflict;
      if (pending) setConflict(pending);
    };
    check();
    return syncEngine.onSyncChange(check);
  }, []);

  const handleSyncNow = async () => {
    if (syncing) return;
    setSyncing(true);
    setJustSynced(false);
    setAlreadySynced(false);
    setSyncHint(null);
    clearTimeout(feedbackTimerRef.current);
    try {
      const result = await syncEngine.forceSync();
      if (result?.reason === 'error') {
        setSyncHint(status.offline);
      } else if (result?.status === 'diverged' || result?.preview?.status === 'diverged') {
        setConflict(result.preview);
      } else if (result?.changed) {
        setJustSynced(true);
        setSyncHint(
          result.status === 'pulled'
            ? status.pulled
            : result.status === 'pushed'
              ? status.pushed
              : status.both,
        );
        feedbackTimerRef.current = setTimeout(() => {
          setJustSynced(false);
          setSyncHint(null);
        }, 2500);
      } else {
        setAlreadySynced(true);
        setSyncHint(status.nothing);
        feedbackTimerRef.current = setTimeout(() => {
          setAlreadySynced(false);
          setSyncHint(null);
        }, 2500);
      }
    } catch {
      /* best-effort: engine logs failures */
    } finally {
      setSyncing(false);
    }
  };

  const handleResolve = async (action) => {
    setConflict(null);
    setSyncing(true);
    setJustSynced(false);
    setAlreadySynced(false);
    setSyncHint(null);
    clearTimeout(feedbackTimerRef.current);
    try {
      let result;
      if (action === 'pull') result = await syncEngine.pullSync();
      else if (action === 'push') result = await syncEngine.pushSync();
      else result = await syncEngine.mergeSync();

      if (result?.reason === 'error') {
        setSyncHint(status.failed);
        return;
      }
      setJustSynced(true);
      setSyncHint(
        action === 'pull'
          ? status.keptCloud
          : action === 'push'
            ? status.keptDevice
            : status.keptBoth,
      );
      feedbackTimerRef.current = setTimeout(() => {
        setJustSynced(false);
        setSyncHint(null);
      }, 2500);
    } catch {
      setSyncHint(status.failed);
    } finally {
      setSyncing(false);
    }
  };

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

  let syncButtonIcon = <ArrowClockwise size={12} className="shrink-0" />;
  if (syncing) {
    syncButtonIcon = <ArrowRepeat size={12} className="animate-spin shrink-0" />;
  } else if (justSynced || alreadySynced) {
    syncButtonIcon = <CheckCircleFill size={12} className="shrink-0" />;
  }

  let syncButtonLabel = status.action.idle;
  if (syncing) {
    syncButtonLabel = status.action.busy;
  } else if (justSynced) {
    syncButtonLabel = status.action.done;
  } else if (alreadySynced) {
    syncButtonLabel = status.action.upToDate;
  }

  let importNote = rows.import.warning;
  if (importError) {
    importNote = <span role="alert" className="settings-row__error">{rows.import.failed}</span>;
  } else if (importOk) {
    importNote = <span role="status">{rows.import.done}</span>;
  }

  const syncOn = syncAvailable && syncConnected;
  let syncIntro = rows.sync.webFact;
  if (syncOn) {
    syncIntro = rows.sync.onFact;
  } else if (syncAvailable) {
    syncIntro = rows.sync.offFact;
  }

  return (
    <>
      {/* ── Sync ── */}
      <SettingsSection anchor="sync" title={rows.sync.label}>
        <p className="settings-intro">{syncIntro}</p>
        {syncOn && (
          <>
            <p className="settings-intro">{rows.sync.partFact}</p>
            <div className="settings-rows">
              <SettingsRow label={status.label} description={syncHint || status.hint}>
                <span role="status" aria-live="polite">
                  <SyncStatusBadge />
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleSyncNow}
                  disabled={syncing}
                >
                  {syncButtonIcon}
                  {syncButtonLabel}
                </Button>
              </SettingsRow>
              <SettingsRow {...rowProps(rows, 'sync-notes')}>
                <Toggle checked={syncNotes} onChange={setSyncNotes} ariaLabel={rows['sync-notes'].label} />
              </SettingsRow>
              <SettingsRow {...rowProps(rows, 'sync-pocket')}>
                <Toggle checked={syncPocket} onChange={setSyncPocket} ariaLabel={rows['sync-pocket'].label} />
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

      {/* ── Sync conflict chooser ── */}
      <SyncConflictDialog
        preview={conflict}
        onClose={() => setConflict(null)}
        onResolve={handleResolve}
      />
    </>
  );
};
