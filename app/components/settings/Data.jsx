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
import { Upload, Download, ArrowCounterclockwise, InfoCircle, ArrowRepeat, ArrowClockwise, CheckCircleFill } from '../../icons';
import { Button } from '../ui/Button';
import { ConfirmButton } from '../ui/ConfirmButton';
import { SyncStatusBadge } from '../ui/SyncStatusBadge';
import { SyncConflictDialog } from '../ui/SyncConflictDialog';
import { Toggle } from '../ui/Toggle';
import { SettingsRow } from '../ui/SettingsRow';
import { SectionLabel } from './profileVisuals';
import { useSettingsStore } from '../../store/useSettingsStore';
import syncTransport from '../../utilities/syncTransport';
import syncEngine from '../../utilities/syncEngineFacade';
import { exportSettings, importFromFile, resetSettings } from '../../widgets/settingsIO';

export const Data = ({ onNavigateToAccounts }) => {
  const [importOk, setImportOk] = useState(false);
  const [importError, setImportError] = useState(null);
  const [showDisclaimer, setShowDisclaimer] = useState(false);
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
            ? 'Downloaded changes from the cloud.'
            : result.status === 'pushed'
              ? 'Uploaded changes to the cloud.'
              : 'Synced.',
        );
        feedbackTimerRef.current = setTimeout(() => {
          setJustSynced(false);
          setSyncHint(null);
        }, 2500);
      } else {
        setAlreadySynced(true);
        setSyncHint('No changes detected.');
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Cross-Device Sync ──────────────────────────────────────── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <SectionLabel>Cross-Device Sync</SectionLabel>
          <p style={{ fontSize: 10.5, color: 'var(--w-ink-5)', marginTop: -4, lineHeight: '1.4' }}>
            Mirror settings, widgets and events across your devices
          </p>
        </div>

        {syncAvailable && syncConnected ? (
          <div style={{
            display: 'flex', flexDirection: 'column',
            padding: '8px 14px', borderRadius: 12,
            background: 'var(--panel-bg)',
            border: '1px solid var(--card-border)',
          }}>
            {/* Status + primary action */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 0' }}>
              <div role="status" aria-live="polite">
                <SyncStatusBadge />
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSyncNow}
                disabled={syncing}
              >
                {syncButtonIcon}
                {syncButtonLabel}
              </Button>
            </div>

            {/* Category toggles */}
            <SettingsRow label="Sync notes" description="Notes and their text">
              <Toggle checked={syncNotes} onChange={setSyncNotes} ariaLabel="Sync notes" />
            </SettingsRow>
            <SettingsRow label="Sync pocket entries" description="Saved links, snippets and folders">
              <Toggle checked={syncPocket} onChange={setSyncPocket} ariaLabel="Sync pocket entries" />
            </SettingsRow>

            <p style={{ fontSize: 10, color: 'var(--w-ink-5)', lineHeight: 1.4, margin: 0, padding: '8px 0', textAlign: 'center' }}>
              {syncHint || 'Auto-syncs once a day: or tap Sync now.'}
            </p>
          </div>
        ) : (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 12px', borderRadius: 12,
            background: 'var(--panel-bg)',
            border: '1px solid var(--card-border)',
          }}>
            <InfoCircle size={13} style={{ color: 'var(--w-ink-4)', flexShrink: 0 }} />
            <p style={{ fontSize: 10.5, color: 'var(--w-ink-4)', lineHeight: 1.45, margin: 0, flex: 1 }}>
              {syncAvailable
                ? 'Sign in with Google in the Accounts tab to sync across devices.'
                : 'Sync is only available in the browser extension.'}
            </p>
            {syncAvailable && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onNavigateToAccounts}
                style={{ color: 'var(--w-accent)' }}
              >
                Open Accounts
              </Button>
            )}
          </div>
        )}
      </div>

      {/* ── Import / Export ──────────────────────────────────────────── */}
      <SectionLabel>Backup &amp; Restore</SectionLabel>
      <p style={{ fontSize: 10.5, color: 'var(--w-ink-5)', marginTop: -4, marginBottom: 10, lineHeight: '1.4' }}>
        Export your settings as a backup, or import from a previous export
      </p>

      <SettingsRow label="Export" description="Save all settings and widgets as a .json file">
        <Button variant="secondary" size="sm" onClick={exportSettings}>
          <Download size={12} />
          Export
        </Button>
      </SettingsRow>
      <SettingsRow
        label={(
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            Import
            <Button variant="bare"
              type="button"
              onMouseEnter={() => setShowDisclaimer(true)}
              onMouseLeave={() => setShowDisclaimer(false)}
              aria-label="Import info"
              style={{
                position: 'relative', background: 'none', border: 'none', padding: 0,
                cursor: 'default', display: 'flex', alignItems: 'center', flexShrink: 0,
              }}
            >
              <InfoCircle size={13} style={{ color: 'var(--w-ink-4)' }} />
              {showDisclaimer && (
                <div
                  style={{
                    position: 'absolute', left: 0, top: '100%', marginTop: 6,
                    width: 220, padding: '8px 12px', borderRadius: 10,
                    fontSize: 10, fontWeight: 500, lineHeight: 1.45,
                    background: 'var(--card-bg)',
                    backdropFilter: 'var(--card-blur)',
                    WebkitBackdropFilter: 'var(--card-blur)',
                    border: '1px solid var(--card-border)',
                    color: 'var(--w-ink-3)',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
                    zIndex: 20,
                  }}
                >
                  Importing will replace all current settings, widgets and data. Notes, connected accounts and sync state are not included in backups. Export first to keep a backup.
                </div>
              )}
            </Button>
          </span>
        )}
        description="Restore from a previous export. Replaces current settings."
      >
        <Button variant="secondary" size="sm" onClick={handleImport}>
          <Upload size={12} />
          Import
        </Button>
      </SettingsRow>

      {importError && (
        <div style={{
          borderRadius: 8, padding: '6px 10px',
          background: 'color-mix(in srgb, var(--w-danger, #ef4444) 8%, transparent)',
          border: '1px solid color-mix(in srgb, var(--w-danger, #ef4444) 20%, transparent)',
          fontSize: 10, fontWeight: 500, color: 'var(--w-danger, #ef4444)',
          lineHeight: 1.4,
        }}>
          {importError}
        </div>
      )}

      {importOk && (
        <p style={{
          fontSize: 10.5, fontWeight: 500,
          color: 'var(--w-success, #22c55e)',
          textAlign: 'center',
        }}>
          ✓ Settings imported successfully. Reloading...
        </p>
      )}

      {/* ── Reset ────────────────────────────────────────────────────── */}
      <SettingsRow label="Reset all settings" description="Clear all settings, widgets and cached data. This cannot be undone.">
        <ConfirmButton
          onConfirm={resetSettings}
          label="Reset all settings"
          danger
          timeout={4000}
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            gap: 6, padding: '7px 14px', borderRadius: 999,
            border: 'none', cursor: 'pointer',
            fontSize: 11.5, fontWeight: 600,
            background: 'color-mix(in srgb, var(--w-danger, #ef4444) 9%, transparent)',
            color: 'var(--w-danger, #ef4444)',
            transition: 'background 0.15s ease',
          }}
        >
          <ArrowCounterclockwise size={12} />
          Reset All Settings
        </ConfirmButton>
      </SettingsRow>

      {/* ── Guidance ─────────────────────────────────────────────────── */}
      <div style={{
        display: 'flex', alignItems: 'flex-start', gap: 8,
        padding: '8px 12px', borderRadius: 10,
        background: 'var(--panel-bg)',
        border: '1px solid var(--card-border)',
      }}>
        <InfoCircle size={13} style={{ color: 'var(--w-ink-4)', flexShrink: 0, marginTop: 1 }} />
        <p style={{ fontSize: 10, fontWeight: 500, color: 'var(--w-ink-4)', lineHeight: 1.45 }}>
          Your data stays in your browser unless you enable cross-device sync, which stores a copy in your private Google Drive app-data folder. Exports are saved as a .json file. Use them to transfer settings between devices or keep a safety backup.
        </p>
      </div>

      {/* ── Sync conflict chooser ─────────────────────────────────────── */}
      <SyncConflictDialog
        preview={conflict}
        onClose={() => setConflict(null)}
        onResolve={handleResolve}
      />
    </div>
  );
};
