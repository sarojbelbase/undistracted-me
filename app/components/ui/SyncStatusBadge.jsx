/**
 * SyncStatusBadge: small indicator showing cross-device sync status.
 *
 * Displays:
 *   - "Synced just now" / "Synced Xm ago" when sync is active
 *   - "Not synced yet" before the first sync
 *   - "Not connected" when Google isn't linked
 *   - "Sync paused" when disabled
 *   - "Sync unavailable" in web mode (no extension APIs)
 *
 * Used in the Accounts & data tab. The words are in settings/copy/accounts.js.
 */

import { useState, useEffect, useCallback } from 'react';
import { ArrowRepeat, CheckCircleFill } from '../../icons';
import syncEngine from '../../utilities/syncEngineFacade';
import syncTransport from '../../utilities/syncTransport';
import { useSettingsStore } from '../../store';
import { accounts } from '../settings/copy/accounts';

const { badge } = accounts.text;

/** Human-readable relative time string (e.g. "just now", "2m ago"). */
const timeAgo = (timestamp) => {
  const diff = Date.now() - timestamp;
  const seconds = Math.floor(diff / 1000);
  if (seconds < 10) return badge.justNow;
  if (seconds < 60) return badge.seconds(seconds);
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return badge.minutes(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return badge.hours(hours);
  const days = Math.floor(hours / 24);
  return badge.days(days);
};

export const SyncStatusBadge = ({ compact = false }) => {
  const syncEnabled = useSettingsStore((s) => s.syncEnabled);
  const [status, setStatus] = useState(() => syncEngine.getSyncStatus());
  const [connected, setConnected] = useState(() => syncTransport.isConnected());

  const refresh = useCallback(() => {
    setStatus(syncEngine.getSyncStatus());
    setConnected(syncTransport.isConnected());
  }, []);

  useEffect(() => {
    refresh();
    const unsub = syncEngine.onSyncChange(() => refresh());
    // Poll every 30s for the "Xm ago" text
    const interval = setInterval(refresh, 30000);
    return () => {
      unsub();
      clearInterval(interval);
    };
  }, [refresh]);

  // ── Not available (web mode) ──────────────────────────────────────────
  if (!status.available) {
    if (compact) return null;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, color: 'var(--w-ink-5)' }}>
        <ArrowRepeat size={12} />
        <span>{badge.unavailable}</span>
      </div>
    );
  }

  // ── Not connected to GitHub ───────────────────────────────────────────
  if (!connected) {
    if (compact) return null;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, color: 'var(--w-ink-5)' }}>
        <ArrowRepeat size={12} />
        <span>{badge.signedOut}</span>
      </div>
    );
  }

  // ── Disabled ──────────────────────────────────────────────────────────
  if (!syncEnabled) {
    if (compact) return null;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, color: 'var(--w-ink-5)' }}>
        <ArrowRepeat size={12} />
        <span>{badge.paused}</span>
      </div>
    );
  }

  // ── Active ────────────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, color: 'var(--w-ink-4)' }}>
      <CheckCircleFill size={11} style={{ color: 'var(--w-accent)' }} />
      <span>{status.lastSyncAt ? badge.synced(timeAgo(status.lastSyncAt)) : badge.never}</span>
    </div>
  );
};

export default SyncStatusBadge;
