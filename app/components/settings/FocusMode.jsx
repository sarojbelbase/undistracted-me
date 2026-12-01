/**
 * Focus Mode: every Focus Mode setting in one place.
 *
 * Sections (separated by space): Search, Tasks, Panels, Background. This
 * replaces the separate FocusModeSettings dialog; Focus Mode reads dateFormat /
 * clockFormat from the global Date & time tab instead.
 *
 * Background is self-contained: it persists via the photos utility (setBgSource
 * + the fm_custom_bg_url localStorage key) and dispatches `focus_mode_changed`
 * so an open Focus Mode picks the change up live.
 *
 * Canvas mode: uses var(--w-*) CSS tokens only.
 */

import { useState, useCallback, useEffect } from 'react';
import {
  ClockFill,
  CalendarEvent,
  Gift,
  GraphUp,
  MusicNoteBeamed,
  Link45deg,
  XLg,
  CheckLg,
} from 'react-bootstrap-icons';
import bgImage from '../../assets/img/bg.webp';
import { useSettingsStore } from '../../store';
import { useGoogleAccountStore } from '../../store/useGoogleAccountStore';
import { Toggle } from '../ui/Toggle';
import { SettingsRow } from '../ui/SettingsRow';
import { SectionLabel } from './profileVisuals';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import {
  getPhotoLibrary,
  downloadCuratedPhotos,
  deletePhoto,
  jumpToPhotoById,
  updatePhotoColor,
  getThumbUrl,
  getBgSource,
  setBgSource,
} from '../../utilities/photos';
import { extractColorFromImage } from '../../utilities/favicon';

const CUSTOM_URL_KEY = 'fm_custom_bg_url';

// ─── Panels ───────────────────────────────────────────────────────────────────

const PANELS = [
  { key: 'pomodoro', label: 'Pomodoro', description: 'Timer and progress bar while a session is running', icon: <ClockFill size={13} /> },
  { key: 'event', label: 'Next Event', description: 'Upcoming event from your calendar or local list', icon: <CalendarEvent size={13} /> },
  { key: 'occasion', label: 'Occasions', description: 'Upcoming birthdays and anniversaries', icon: <Gift size={13} /> },
  { key: 'stock', label: 'NEPSE Stock', description: 'Live NEPSE price, sparkline and OHL data', icon: <GraphUp size={13} /> },
  { key: 'spotify', label: 'Music Player', description: 'Spotify or browser media session (YouTube, SoundCloud…)', icon: <MusicNoteBeamed size={13} /> },
];

// ─── Background helpers ──────────────────────────────────────────────────────

const notifyFocusModeChanged = () => {
  globalThis.dispatchEvent(new Event('focus_mode_changed'));
};

const writeCustomUrl = (url) => {
  try {
    if (url) localStorage.setItem(CUSTOM_URL_KEY, url);
    else localStorage.removeItem(CUSTOM_URL_KEY);
  } catch { /* storage unavailable */ }
};

const VALID_HTTPS = /^https?:\/\/.+/i;
const VALID_EXT = /^https:\/\/.+\.(jpg|jpeg|png|webp|gif|avif|svg)(\?.*)?$/i;
const classifyUrl = (raw) => {
  const s = raw.trim();
  if (!s) return { ok: false, hint: null };
  if (VALID_EXT.test(s)) return { ok: true, hint: null };
  if (VALID_HTTPS.test(s)) return { ok: true, hint: 'No image extension detected: will verify on Apply.' };
  return { ok: false, hint: 'Must be a valid https:// URL.' };
};

const ActiveBadge = () => (
  <>
    <div
      className="absolute inset-0 pointer-events-none"
      style={{ boxShadow: 'inset 0 0 0 2.5px var(--w-accent)', borderRadius: 'inherit' }}
    />
    <div
      className="absolute bottom-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full"
      style={{ background: 'var(--w-accent)', color: 'var(--w-accent-fg)', fontSize: 9, fontWeight: 700 }}
    >
      <CheckLg size={9} /><span>Active</span>
    </div>
  </>
);

// ─── Curated photo tile ──────────────────────────────────────────────────────

const PhotoTile = ({ photo, active, fetching, color, onExtractColor, onSet, onDelete }) => {
  const [loaded, setLoaded] = useState(false);
  const thumbSrc = getThumbUrl(photo) || photo.small || photo.url || photo.regular;

  const handleLoad = (e) => {
    setLoaded(true);
    if (!photo.color) onExtractColor(photo.id, e.currentTarget);
  };

  return (
    <div
      className="relative rounded-lg overflow-hidden group"
      style={{
        aspectRatio: '4/3',
        background: color || '#1a1a1e',
        opacity: fetching ? 0.55 : 1,
        transition: 'opacity 0.3s',
      }}
    >
      <img
        src={thumbSrc}
        alt=""
        aria-hidden
        decoding="async"
        loading="lazy"
        crossOrigin="anonymous"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        style={{
          filter: loaded ? 'none' : 'blur(10px)',
          transform: loaded ? 'scale(1)' : 'scale(1.1)',
          opacity: loaded ? 1 : 0.72,
          transition: 'filter 0.45s ease, transform 0.45s ease, opacity 0.3s ease',
        }}
        onLoad={handleLoad}
      />
      {!loaded && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'linear-gradient(90deg, rgba(0,0,0,0.04) 0%, rgba(0,0,0,0.08) 50%, rgba(0,0,0,0.04) 100%)',
            backgroundSize: '200% 100%',
            animation: 'shimmer 1.4s ease-in-out infinite',
          }}
        />
      )}
      {active && <ActiveBadge />}
      {!active && loaded && !fetching && (
        <div
          className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150"
          style={{ background: 'rgba(0,0,0,0.30)' }}
        >
          <button
            onClick={(e) => { e.stopPropagation(); onSet(); }}
            style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px',
              borderRadius: 999, border: '1px solid rgba(255,255,255,0.25)',
              background: 'rgba(0,0,0,0.5)', color: '#fff', fontSize: 10, fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <CheckLg size={10} /> Set as Background
          </button>
        </div>
      )}
      <button
        onClick={onDelete}
        className="absolute top-1 right-1 z-10 w-4 h-4 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
        style={{ background: 'rgba(0,0,0,0.6)', color: '#fff', border: '1px solid transparent' }}
        aria-label="Remove photo"
      >
        <XLg size={7} />
      </button>
    </div>
  );
};

// ─── Curated photos panel ────────────────────────────────────────────────────

const CuratedPanel = ({ activeId, onApply, onApplyDefault }) => {
  const [allPhotos, setAllPhotos] = useState(() => getPhotoLibrary());
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [photoColors, setPhotoColors] = useState({});

  useEffect(() => {
    setFetching(true);
    setFetchError(null);
    downloadCuratedPhotos()
      .then((photos) => {
        if (photos?.length) setAllPhotos(photos);
        else if (!getPhotoLibrary().length) setFetchError('Could not reach the server. Check your connection.');
      })
      .catch(() => {
        if (!getPhotoLibrary().length) setFetchError('Something went wrong. Please try again.');
      })
      .finally(() => setFetching(false));
  }, []);

  const handleColorExtracted = useCallback((id, color) => {
    setPhotoColors((prev) => ({ ...prev, [id]: color }));
    updatePhotoColor(id, color);
  }, []);

  const extractColor = useCallback((id, imgEl) => {
    extractColorFromImage(imgEl, (c) => handleColorExtracted(id, c));
  }, [handleColorExtracted]);

  const handleDelete = (id) => {
    deletePhoto(id);
    setAllPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const showShimmers = fetching && allPhotos.length === 0;

  return (
    <div className="flex flex-col gap-2">
      {fetching && (
        <div style={{ height: 3, borderRadius: 2, overflow: 'hidden', background: 'var(--w-surface-2)' }}>
          <div style={{ height: '100%', borderRadius: 2, width: '40%', background: 'var(--w-accent)', animation: 'bpIndeterminate 1.4s cubic-bezier(0.4,0,0.6,1) infinite' }} />
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5 overflow-y-auto" style={{ maxHeight: 248, scrollbarWidth: 'none', pointerEvents: fetching ? 'none' : undefined }}>
        {/* Built-in default */}
        <button
          className="relative rounded-lg overflow-hidden cursor-pointer group"
          style={{ aspectRatio: '4/3', display: 'block', padding: 0, border: 'none' }}
          onClick={onApplyDefault}
          aria-label="Use built-in background"
        >
          <img src={bgImage} alt="" aria-hidden decoding="async" className="w-full h-full object-cover" />
          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-150" style={{ background: 'rgba(0,0,0,0.28)' }} />
          {activeId === null && <ActiveBadge />}
          <div className="absolute bottom-1 left-1 pointer-events-none">
            <span className="text-[8px] font-bold uppercase px-1.5 py-0.5 rounded" style={{ background: 'rgba(0,0,0,0.52)', color: '#fff', letterSpacing: '0.06em' }}>Default</span>
          </div>
        </button>

        {allPhotos.map((ph) => {
          const uid = ph.id;
          return (
            <PhotoTile
              key={uid}
              photo={ph}
              active={uid === activeId}
              fetching={fetching}
              color={photoColors[ph.id] || ph.color}
              onExtractColor={extractColor}
              onSet={() => onApply(ph)}
              onDelete={() => handleDelete(uid)}
            />
          );
        })}

        {showShimmers && Array.from({ length: 6 }).map((_, i) => (
          <div
            key={`shimmer-slot-${i}`}
            className="relative rounded-lg overflow-hidden"
            style={{ aspectRatio: '4/3', background: 'var(--panel-bg)', border: '1px solid var(--w-surface-2)' }}
          >
            <div className="absolute inset-0" style={{
              background: 'linear-gradient(90deg, rgba(0,0,0,0.04) 0%, rgba(0,0,0,0.08) 50%, rgba(0,0,0,0.04) 100%)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 1.4s ease-in-out infinite',
            }} />
          </div>
        ))}
      </div>
      {fetchError && (
        <p className="text-[10px] font-medium text-center px-2 py-1.5 rounded-lg"
          style={{ background: 'rgba(239,68,68,0.14)', color: 'var(--w-danger)', border: '1px solid rgba(239,68,68,0.32)' }}>
          {fetchError}
        </p>
      )}
    </div>
  );
};

// ─── Custom URL panel ────────────────────────────────────────────────────────

const CustomPanel = ({ active, initialCustomUrl, onApply, onClear }) => {
  const [value, setValue] = useState(initialCustomUrl || '');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const { ok: syntaxOk, hint } = classifyUrl(value);

  useEffect(() => () => setPreviewUrl(null), []);

  const handleApply = () => {
    const url = value.trim();
    if (!url || !classifyUrl(url).ok) return;
    onApply(url);
  };

  const handleClear = () => {
    setValue('');
    setPreviewUrl(null);
    setErrorMsg('');
    onClear();
  };

  const verifyAndPreview = () => {
    const url = value.trim();
    if (!classifyUrl(url).ok) { setErrorMsg('Enter an https:// image URL to continue.'); return; }
    setErrorMsg('');
    setPreviewUrl(url);
  };

  return (
    <div className="flex flex-col gap-3">
      <Input
        pill
        type="url"
        value={value}
        onChange={(e) => { setValue(e.target.value); setPreviewUrl(null); setErrorMsg(''); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) verifyAndPreview(); }}
        placeholder="https://example.com/photo.jpg"
        autoComplete="off"
        spellCheck={false}
        icon={<Link45deg size={13} />}
      />
      {hint && !errorMsg && <p className="text-xs" style={{ color: 'var(--w-ink-4)', margin: 0 }}>{hint}</p>}
      {errorMsg && <p className="text-xs font-medium" style={{ color: 'var(--w-danger)', margin: 0 }}>{errorMsg}</p>}
      {previewUrl && (
        <div className="w-full rounded-xl overflow-hidden" style={{ aspectRatio: '16/9', background: 'var(--panel-bg)' }}>
          <img src={previewUrl} alt="Preview" className="w-full h-full object-cover" />
        </div>
      )}
      <div className="flex gap-2">
        {initialCustomUrl && (
          <Button variant="secondary" size="sm" onClick={handleClear}>Clear</Button>
        )}
        <Button variant="primary" size="sm" onClick={handleApply} disabled={!value.trim() || !syntaxOk}>
          {active ? 'Update URL' : 'Use This URL'}
        </Button>
      </div>
    </div>
  );
};

// ─── Main export ─────────────────────────────────────────────────────────────

export const FocusMode = () => {
  // Search
  const focusSearchBar = useSettingsStore((s) => s.focusSearchBar ?? true);
  const setFocusSearchBar = useSettingsStore((s) => s.setFocusSearchBar);
  const focusSearchTopSites = useSettingsStore((s) => s.focusSearchTopSites ?? true);
  const setFocusSearchTopSites = useSettingsStore((s) => s.setFocusSearchTopSites);
  const focusSearchWeb = useSettingsStore((s) => s.focusSearchWeb ?? true);
  const setFocusSearchWeb = useSettingsStore((s) => s.setFocusSearchWeb);

  // Tasks
  const focusTasks = useSettingsStore((s) => s.focusTasks ?? true);
  const setFocusTasks = useSettingsStore((s) => s.setFocusTasks);
  const googleConnected = useGoogleAccountStore((s) => s.connected);
  const googleProfile = useGoogleAccountStore((s) => s.profile);
  const googleConnecting = useGoogleAccountStore((s) => s.connecting);
  const googleConnect = useGoogleAccountStore((s) => s.connect);
  const googleDisconnect = useGoogleAccountStore((s) => s.disconnect);

  // Panels
  const focusPanels = useSettingsStore((s) => s.focusPanels ?? {});
  const setFocusPanelEnabled = useSettingsStore((s) => s.setFocusPanelEnabled);
  const allOn = PANELS.every((p) => focusPanels[p.key] ?? true);
  const toggleAllPanels = () => {
    PANELS.forEach((p) => setFocusPanelEnabled(p.key, !allOn));
  };

  // Background
  const focusBgSync = useSettingsStore((s) => s.focusBgSync);
  const setFocusBgSync = useSettingsStore((s) => s.setFocusBgSync);
  const [bgSource, setBgSourceState] = useState(() => getBgSource());
  const [tab, setTab] = useState(() => (getBgSource() === 'custom' ? 'custom' : 'curated'));
  const [customUrl, setCustomUrl] = useState(() => {
    try { return localStorage.getItem(CUSTOM_URL_KEY) || null; } catch { return null; }
  });
  const [activePhotoId, setActivePhotoId] = useState(() => {
    if (getBgSource() === 'curated') return getPhotoLibrary()[0]?.id ?? null;
    return null;
  });

  const applyPhoto = useCallback((photo) => {
    jumpToPhotoById(photo.id, photo);
    setBgSource('curated');
    setBgSourceState('curated');
    setActivePhotoId(photo.id);
    notifyFocusModeChanged();
  }, []);

  const applyDefault = useCallback(() => {
    setBgSource('default');
    setBgSourceState('default');
    setActivePhotoId(null);
    notifyFocusModeChanged();
  }, []);

  const applyCustom = useCallback((url) => {
    setBgSource('custom');
    writeCustomUrl(url);
    setCustomUrl(url);
    setBgSourceState('custom');
    notifyFocusModeChanged();
  }, []);

  const clearCustom = useCallback(() => {
    setBgSource('default');
    writeCustomUrl(null);
    setCustomUrl(null);
    setBgSourceState('default');
    notifyFocusModeChanged();
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Search ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SectionLabel>Search</SectionLabel>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <SettingsRow label="Show Search Bar" description="Display search in the center of Focus Mode">
            <Toggle checked={focusSearchBar} onChange={setFocusSearchBar} ariaLabel="Show Search Bar" />
          </SettingsRow>
          <SettingsRow label="Top Sites" description="Your most-visited sites when the bar is empty">
            <Toggle checked={focusSearchTopSites} onChange={setFocusSearchTopSites} ariaLabel="Top Sites" />
          </SettingsRow>
          <SettingsRow label="Web Suggestions" description="Autocomplete suggestions from the web">
            <Toggle checked={focusSearchWeb} onChange={setFocusSearchWeb} ariaLabel="Web Suggestions" />
          </SettingsRow>
        </div>
      </div>

      {/* ── Tasks ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SectionLabel>Tasks</SectionLabel>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <SettingsRow label="Show in Focus Mode" description="Display the Tasks pill in the bottom-right corner">
            <Toggle checked={focusTasks} onChange={setFocusTasks} ariaLabel="Show in Focus Mode" />
          </SettingsRow>
          <SettingsRow
            label="Google Tasks"
            description={googleConnected
              ? (googleProfile?.email ?? 'Connected')
              : 'Add, complete and track tasks from your Google Tasks lists'}
          >
            {googleConnected ? (
              <Button variant="secondary" size="sm" onClick={googleDisconnect}>Disconnect</Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={googleConnect} disabled={googleConnecting}>
                {googleConnecting ? 'Connecting…' : 'Connect'}
              </Button>
            )}
          </SettingsRow>
        </div>
      </div>

      {/* ── Panels ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SectionLabel>Panels</SectionLabel>
        <div style={{
          display: 'flex', flexDirection: 'column',
          borderRadius: 12,
          border: '1px solid var(--card-border)',
          overflow: 'hidden',
        }}>
          {PANELS.map((p, i) => {
            const active = focusPanels[p.key] ?? true;
            const isLast = i === PANELS.length - 1;
            return (
              <div
                key={p.key}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '9px 12px',
                  background: 'var(--panel-bg)',
                  borderBottom: isLast ? 'none' : '1.5px solid var(--w-divider)',
                }}
              >
                <div style={{
                  width: 26, height: 26, borderRadius: 7, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: active
                    ? 'color-mix(in srgb, var(--w-accent) 12%, transparent)'
                    : 'rgba(0,0,0,0.04)',
                  color: active ? 'var(--w-accent)' : 'var(--w-ink-5)',
                }}>
                  {p.icon}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 11.5, fontWeight: 600, lineHeight: 1.2, color: active ? 'var(--w-ink-2)' : 'var(--w-ink-4)', margin: 0 }}>
                    {p.label}
                  </p>
                  <p style={{ fontSize: 10, color: 'var(--w-ink-5)', marginTop: 1, lineHeight: 1.3 }}>
                    {p.description}
                  </p>
                </div>
                <Toggle
                  checked={active}
                  onChange={(v) => setFocusPanelEnabled(p.key, v)}
                  ariaLabel={p.label}
                />
              </div>
            );
          })}
        </div>
        <div>
          <Button variant="secondary" size="sm" onClick={toggleAllPanels}>
            {allOn ? 'Hide all panels' : 'Show all panels'}
          </Button>
        </div>
        <p style={{ fontSize: 10.5, color: 'var(--w-ink-5)', lineHeight: 1.5, margin: 0 }}>
          Panels with no data (e.g. no running Pomodoro) are hidden automatically.
        </p>
      </div>

      {/* ── Background ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SectionLabel>Background</SectionLabel>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <SettingsRow
            label="Mirror canvas background"
            description="Use the photo or custom image set in Canvas mode. Turn off to choose a background here."
          >
            <Toggle checked={focusBgSync} onChange={setFocusBgSync} ariaLabel="Mirror canvas background" />
          </SettingsRow>
        </div>
        <div style={{
          opacity: focusBgSync ? 0.45 : 1,
          pointerEvents: focusBgSync ? 'none' : undefined,
          transition: 'opacity 0.2s ease',
          display: 'flex', flexDirection: 'column', gap: 10,
        }}>
          <SegmentedControl
            ariaLabel="Background source"
            options={[
              { value: 'curated', label: 'Curated Photos' },
              { value: 'custom', label: 'Custom URL' },
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === 'curated' && (
            <CuratedPanel
              activeId={bgSource === 'curated' ? activePhotoId : null}
              onApply={applyPhoto}
              onApplyDefault={applyDefault}
            />
          )}
          {tab === 'custom' && (
            <CustomPanel
              active={bgSource === 'custom'}
              initialCustomUrl={customUrl}
              onApply={applyCustom}
              onClear={clearCustom}
            />
          )}
        </div>
      </div>

    </div>
  );
};
