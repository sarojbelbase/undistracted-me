/**
 * Data: Cross-device sync, import, export and reset.
 *
 * Own tab in the main Settings panel.
 * Groups all data management concerns: sync, backup, restore, reset.
 *
 * Note: the GitHub account connection (connect/disconnect) lives in the
 * Accounts tab; this tab only surfaces sync status and actions.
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

export const Data = ({ onNavigateToAccounts }) => {
  const [importOk, setImportOk] = useState(false);
  const [importError, setImportError] = useState(null);
  const { syncNotes, syncPocket, setSyncNotes, setSyncPocket } = useSettingsStore();

  // ── Sync state ─────────────────────────────────────────────────────
  const [syncConnected, setSyncConnected] = useState(() => syncTransport.isConnected());
  // Sync runs only inside the extension: its Drive appDataFolder backend needs
  // the `drive.appdata` scope, which Google won't grant to web apps. Constant for
  // the page's lifetime, so read it once instead of holding it in state.
  const syncAvailable = syncEngine.getSyncStatus().available;

  // Keep the connection state fresh. A Google sign-in/out happens in the
  // Accounts tab *after* this component mounts, so a one-time read would leave
  // a stale "Sign in with Google" prompt (or stale sync controls) indefinitely.
  // React to the `google_account_changed` event that useGoogleAccountStore
  // dispatches on connect/disconnect.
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
      if (result?.status === 'diverged' || result?.preview?.status === 'diverged') {
        setConflict(result.preview);
      } else if (result?.changed) {
        setJustSynced(true);
        setSyncHint(
          result.status === 'pulled'
            ? 'Downloaded changes'
            : result.status === 'pushed'
              ? 'Uploaded changes'
              : 'Synced.',
        );
        feedbackTimerRef.current = setTimeout(() => {
          setJustSynced(false);
          setSyncHint(null);
        }, 2500);
      } else {
        setAlreadySynced(true);
        setSyncHint('No changes found');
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
      if (action === 'pull') await syncEngine.pullSync();
      else if (action === 'push') await syncEngine.pushSync();
      else await syncEngine.mergeSync();

      setJustSynced(true);
      setSyncHint(
        action === 'pull'
          ? 'Downloaded the cloud to this device.'
          : action === 'push'
            ? 'Uploaded this device to the cloud.'
            : 'Merged both devices.',
      );
      feedbackTimerRef.current = setTimeout(() => {
        setJustSynced(false);
        setSyncHint(null);
      }, 2500);
    } catch {
      setSyncHint('Sync failed. Please try again.');
    } finally {
      setSyncing(false);
    }
  };

  const handleImport = () => {
    setImportError(null);
    setImportOk(false);
    importFromFile((err) => {
      if (err) {
        setImportError(String(err));
        feedbackTimerRef.current = setTimeout(() => setImportError(null), 4000);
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

  let syncButtonLabel = 'Sync now';
  if (syncing) {
    syncButtonLabel = 'Syncing…';
  } else if (justSynced) {
    syncButtonLabel = 'Synced';
  } else if (alreadySynced) {
    syncButtonLabel = 'Already synced';
  }

  return (
    <div className="settings-stack">

      {/* ── Sync ── */}
      <SettingsSection title="Sync">
        <p className="settings-intro">
          Settings, widgets and events on all your devices. Data stays in this browser unless sync is on. Sync keeps a copy in your Google Drive app folder.
        </p>
        <div className="settings-rows">
          {syncAvailable && syncConnected ? (
            <>
              <SettingsRow label="Status" description={syncHint || 'Syncs once a day'}>
                <span role="status" aria-live="polite">
                  <SyncStatusBadge />
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSyncNow}
                  disabled={syncing}
                >
                  {syncButtonIcon}
                  {syncButtonLabel}
                </Button>
              </SettingsRow>
              <SettingsRow label="Sync notes" description="Notes and their text">
                <Toggle checked={syncNotes} onChange={setSyncNotes} ariaLabel="Sync notes" />
              </SettingsRow>
              <SettingsRow label="Sync pocket entries" description="Saved links, snippets and folders">
                <Toggle checked={syncPocket} onChange={setSyncPocket} ariaLabel="Sync pocket entries" />
              </SettingsRow>
            </>
          ) : (
            <SettingsRow
              label="Sync"
              description={syncAvailable ? 'Sign in with Google to turn it on' : 'Only in the browser extension'}
            >
              {syncAvailable && (
                <Button variant="secondary" size="sm" onClick={onNavigateToAccounts}>
                  Open Accounts
                </Button>
              )}
            </SettingsRow>
          )}
        </div>
      </SettingsSection>

      {/* ── Backup ── */}
      <SettingsSection title="Backup">
        <div className="settings-rows">
          <SettingsRow label="Export" description="Save all settings and widgets as a .json file">
            <Button variant="secondary" size="sm" onClick={exportSettings}>
              <Download size={12} aria-hidden="true" />
              Export
            </Button>
          </SettingsRow>
          <SettingsRow
            label="Import"
            description="Replaces settings, widgets and data. Notes and accounts are not included."
          >
            <Button variant="secondary" size="sm" onClick={handleImport}>
              <Upload size={12} aria-hidden="true" />
              Import
            </Button>
          </SettingsRow>
        </div>
        {importError && <p role="alert" className="um-dt__error">{importError}</p>}
        {importOk && <p role="status" className="settings-intro">Imported. Reloading…</p>}
      </SettingsSection>

      {/* ── Reset ── */}
      <SettingsSection title="Reset">
        <div className="settings-rows">
          <SettingsRow label="Reset all settings" description="Clears settings, widgets and cached data. Cannot be undone.">
            <ConfirmButton
              variant="danger"
              size="sm"
              danger
              timeout={4000}
              label="Reset all settings"
              onConfirm={resetSettings}
            >
              <ArrowCounterclockwise size={12} aria-hidden="true" />
              Reset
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
    </div>
  );
};
