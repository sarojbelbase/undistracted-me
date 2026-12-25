import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react';
import { useAgeLabel } from '../../hooks/useAgeLabel';
import { useOnline } from '../../hooks/useOnline';
import { BalloonFill, HeartFill, StarFill, PersonHeart, PencilFill, Pin, PinFill, PlusLg, Trash3Fill } from '../../icons';
import { EmptyState } from '../../components/ui/EmptyState';
import { EMPTY_STATES } from '../../constants/emptyStates';
import { IconButton } from '../../components/ui/IconButton';
import { Notice } from '../../components/ui/Notice';
import { OfflineMark } from '../../components/ui/NoInternet';
import { RowActions } from '../../components/ui/RowActions';
import { BaseWidget } from '../BaseWidget';
import { WidgetHeader } from '../../components/ui/WidgetHeader';
import { Divider } from '../../components/ui/Divider';
import { usePinToCountdown } from '../countdown/usePinToCountdown';
import { CountdownPinChooser } from '../countdown/CountdownPinChooser';
import {
  getContactBirthdays,
  loadCachedContacts,
  loadContactsSyncedAt,
  isContactsConnected,
} from '../../utilities/googleContacts';
import { isOfflineError } from '../../utilities/online';
import { askDataConsent } from '../../utilities/dataConsent';
import { computeUpcoming, dayLabel, daysLabel, occasionTitle, typeLabel } from './utils';
import { lazyPanel } from '../lazyPanel';
import { UnifiedAddDialogPanel } from '../../components/ui/lazyUnifiedAddDialog';
import config from './config';
import { GlanceTile } from '../../components/ui/GlanceTile';
import { useWidgetSize } from '../WidgetSizeContext';
import { useFitRows } from '../events/useFitRows';
import { GOOGLE_ACCOUNT_CHANGED, useGoogleAccountStore } from '../../store/useGoogleAccountStore';
import { RefreshIcon } from '../../assets/svg/RefreshIcon';
import { OCCASION_ANNIVERSARY_COLOR, OCCASION_SPECIAL_COLOR } from '../../theme/canvas';
import { Avatar } from './Avatar';
import { OCCASIONS_COPY as COPY } from './copy';
import { removeOwn, useOwnOccasions } from './useOwnOccasions';

const SettingsPanel = lazyPanel(() => import('./Settings'), 'OccasionsSettings');
const OccasionsSettings = SettingsPanel.Component;

const UnifiedAddDialog = UnifiedAddDialogPanel.Component;

const CONTACTS_REUSE_MS = 24 * 60 * 60 * 1000;

// ─── One occasion ─────────────────────────────────────────────────────────────

const KINDS = {
  birthday: [BalloonFill, 'var(--w-accent)'],
  anniversary: [HeartFill, OCCASION_ANNIVERSARY_COLOR],
  other: [StarFill, OCCASION_SPECIAL_COLOR],
};

/** Today is a filled chip, this week is accented and the rest is quiet. */
const nearness = (days) => {
  if (days === 0) return 'today';
  return days <= 7 ? 'urgent' : 'normal';
};

const ListRow = ({ entry, pinned, elsewhere, onPin, onEdit }) => {
  const [KindIcon, color] = KINDS[entry.type] ?? KINDS.birthday;
  const pin = onPin && {
    label: pinned ? COPY.unpin : COPY.pin,
    icon: pinned ? <PinFill size={13} /> : <Pin size={13} />,
    onClick: onPin,
  };
  // Yours can be changed right here. The others live in your contacts.
  const own = entry._source === 'manual';
  const primary = own ? { label: COPY.editShort, icon: <PencilFill size={13} />, onClick: onEdit } : pin;
  const items = own ? [
    ...(pin ? [{ label: pin.label, icon: pin.icon, onSelect: pin.onClick }, { divider: true }] : []),
    { label: COPY.removeShort, icon: <Trash3Fill size={13} />, danger: true, onSelect: () => removeOwn(entry) },
  ] : [];

  return (
    <div className="occ-row">
      <Avatar name={entry.name} photoUrl={entry.photoUrl} />
      <div className="occ-row__info">
        <div className="occ-row__name">{entry.name}</div>
        <div className="occ-row__what">
          <KindIcon size={10} className="occ-row__kind" style={{ color, flexShrink: 0 }} aria-hidden="true" />
          {typeLabel(entry.type)}
          <span className="occ-row__date">{dayLabel(entry, 'short')}</span>
        </div>
      </div>
      <div className="occ-row__end">
        <span className={`occ-days-chip occ-days-chip--${nearness(entry.daysAway)}`}>
          {pinned || elsewhere ? <PinFill size={9} aria-hidden="true" /> : null}
          {daysLabel(entry.daysAway)}
        </span>
        {primary ? <RowActions primary={primary} items={items} /> : null}
      </div>
    </div>
  );
};

// ─── Main widget ──────────────────────────────────────────────────────────────

export const Widget = ({ id, onRemove }) => {
  const [raw, setRaw] = useState([]);
  const own = useOwnOccasions();
  const online = useOnline();
  const [syncedAt, setSyncedAt] = useState(() => loadContactsSyncedAt());
  const [loading, setLoading] = useState(false);
  const [connected, setConnected] = useState(() => isContactsConnected());
  const [error, setError] = useState(null);
  const [dialog, setDialog] = useState(null); // {} adds, { initial } edits
  const ageLabel = useAgeLabel(syncedAt);

  // Countdown-face pin: enumerate every countdown instance so pinning can ask
  // which face to target when more than one exists. Occasions are snapshots
  // ({ type: 'occasion', id, title, nextDate }), so no occasion list is needed
  // for labels.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown();

  // Load cached contacts from chrome.storage.local on mount (async).
  useEffect(() => {
    let cancelled = false;
    loadCachedContacts().then(entries => {
      if (!cancelled && entries.length > 0) setRaw(entries);
    });
    return () => { cancelled = true; };
  }, []);

  // Guard `sync`'s post-await setState so unmounting mid-sync (or navigating
  // away) can't write state to an unmounted tree.
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);

  // Contacts older than a day are read again, as soon as there is internet.
  useEffect(() => {
    if (online && connected && Date.now() - (loadContactsSyncedAt() ?? 0) > CONTACTS_REUSE_MS) sync(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, connected]);

  // React to Google account connect/disconnect from Settings → Accounts tab
  useEffect(() => {
    const handler = (e) => {
      if (e.detail?.connected) {
        sync(false); // silently fetch contacts after connect
      } else {
        setRaw([]);
        setConnected(false);
        setSyncedAt(null);
      }
    };
    globalThis.addEventListener(GOOGLE_ACCOUNT_CHANGED, handler);
    return () => globalThis.removeEventListener(GOOGLE_ACCOUNT_CHANGED, handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sync = useCallback(async (interactive = true) => {
    // Firefox only asks while the click is fresh, and the contacts come first.
    const consent = interactive ? askDataConsent('authenticationInfo') : true;
    setLoading(true);
    setError(null);
    try {
      const entries = await getContactBirthdays(interactive);
      if (!mountedRef.current) return;
      setRaw(entries);
      const ts = Date.now();
      setSyncedAt(ts);
      setConnected(true);
    } catch (err) {
      if (!mountedRef.current) return;
      if (interactive) {
        if (err.message === 'Not authenticated') {
          await consent;
          useGoogleAccountStore.getState().connect(); // syncs again once signed in
        } else if (err.message === 'SERVICE_DISABLED') {
          setError(COPY.google.refused);
        } else if (!isOfflineError(err)) {
          setError(COPY.google.failed);
        }
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  // Compute upcoming list (enriched + sorted + max 3) from both contacts + manual
  const allRaw = useMemo(() => [...raw, ...own], [raw, own]);
  const { cols, rows } = useWidgetSize();
  const isGlance = cols === 1 && rows === 1;
  const isTall = rows >= 3;
  const upcoming = useMemo(() => computeUpcoming(allRaw, isTall ? 12 : 3), [allRaw, isTall]);
  const listRef = useRef(null);
  useFitRows(listRef, upcoming, undefined, isTall);

  const settings = {
    preload: SettingsPanel.preload,
    onRemove,
    settingsContent: () => <OccasionsSettings />,
    settingsTitle: config.title,
  };
  const addDialog = dialog ? (
    <Suspense fallback={null}>
      <UnifiedAddDialog type="occasion" {...dialog} onClose={() => setDialog(null)} />
    </Suspense>
  ) : null;

  // ── Content ──────────────────────────────────────────────────────────────
  function renderContent() {
    if (!connected && own.length === 0) {
      return (
        <EmptyState
          fill
          size="sm"
          icon={<PersonHeart size={18} />}
          title={EMPTY_STATES.occasions.unconnected.title}
          text={EMPTY_STATES.occasions.unconnected.text}
        />
      );
    }
    if (upcoming.length === 0) {
      return (
        <EmptyState
          fill
          size="sm"
          icon={<BalloonFill size={18} />}
          title={EMPTY_STATES.occasions.empty.title}
          text={EMPTY_STATES.occasions.empty.text}
        />
      );
    }
    return (
      <div ref={listRef} className={`occ-list flex flex-col flex-1 min-h-0 ${isTall ? 'relative overflow-hidden' : 'overflow-y-auto'}`}>
        {upcoming.map((entry) => {
          const target = { type: 'occasion', id: entry.id, title: occasionTitle(entry), nextDate: entry.nextDate.toISOString() };
          return (
            <ListRow
              key={entry.id}
              entry={entry}
              pinned={isPinned(target)}
              elsewhere={isPinnedElsewhere(target)}
              onPin={countdownIds.length > 0 ? () => pin(target) : undefined}
              onEdit={() => setDialog({ initial: entry })}
            />
          );
        })}
      </div>
    );
  }

  // ── Render ──────────────────────────────────────────────────────────────────────────────
  if (isGlance) {
    const next = upcoming[0];
    return (
      <>
        <BaseWidget className="flex flex-col" {...settings}>
          {next ? (
            <GlanceTile
              phrase
              value={occasionTitle(next)}
              label={daysLabel(next.daysAway)}
              tone={next.daysAway === 0 ? 'accent' : undefined}
            />
          ) : (
            <GlanceTile
              icon={<BalloonFill size={18} />}
              label={COPY.tile}
              onClick={() => setDialog({})}
              onPreload={UnifiedAddDialogPanel.preload}
              ariaLabel={COPY.addAria}
            />
          )}
        </BaseWidget>
        {addDialog}
      </>
    );
  }

  return (
    <>
      <BaseWidget className="flex flex-col overflow-hidden" {...settings}>
        <WidgetHeader
          className="px-3 pt-2.5 pb-2"
          icon={<BalloonFill size={14} />}
          title={COPY.title}
          count={connected && !online ? <OfflineMark at={syncedAt} /> : ageLabel || undefined}
          actions={[
            connected && (
              <IconButton
                key="refresh"
                label={COPY.google.refresh}
                size="sm"
                disabled={loading || !online}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => sync(true)}
              >
                <RefreshIcon spinning={loading} />
              </IconButton>
            ),
            <IconButton
              key="add"
              label={COPY.addAria}
              size="sm"
              accent
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => setDialog({})}
              onPointerEnter={UnifiedAddDialogPanel.preload}
              onFocus={UnifiedAddDialogPanel.preload}
            >
              <PlusLg size={14} />
            </IconButton>,
          ]}
        />
        <Divider />
        {error && connected ? <div className="occ-error"><Notice tone="warn" role="status">{error}</Notice></div> : null}
        {renderContent()}
      </BaseWidget>
      {addDialog}
      {chooser && <CountdownPinChooser chooser={chooser} />}
    </>
  );
};
