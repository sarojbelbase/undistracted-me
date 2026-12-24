// ─── Focus Mode Search Bar ────────────────────────────────────────────────────
//
// Pill-shaped search bar with engine picker and autocomplete suggestions.
// Search history stored in localStorage (not in exportable settings).
// Only rendered inside FocusMode: lives at panels/ per convention.


import { useState, useRef, useEffect, useCallback } from 'react';

import { getHistory, switchToTab } from '../hooks';
import { getTokens, FM_BORDER, FM_INK_3 } from '../theme';
import { TooltipBtn } from '../../ui/TooltipBtn';
import { Input } from '../../ui/Input';
import { useSettingsStore } from '../../../store';
import { detectUrl, EngineIcon } from '../../../utilities/searchEngines';
import { track, TELEMETRY_EVENTS } from '../../../utilities/telemetry';
import { getTopSites } from '../../../utilities/index';
import { useSearchCore } from '../../Search';
import { Search } from '../../../icons';
import { GlobeIcon } from '../../../assets/svg/GlobeIcon';
import { BrowserTabIcon as TabIcon } from '../../../assets/svg/BrowserTabIcon';
import { ClockIcon } from '../../../assets/svg/ClockIcon';
import { Button } from '../../ui/Button';
import { FaviconIcon } from '../../ui/FaviconIcon';
import { useSharedBookmarks } from '../../../hooks/useSharedBookmarks';
import { siteRowsFor } from './siteRows';
import { evaluateCalc } from '../../../utilities/calc';
import { mono } from '../../../theme/mono';

// ── Suggestions Dropdown ───────────────────────────────────────────────────────
const PILL_TINTS = {
  'Switch': { bg: 'var(--w-mono-soft, rgba(96,165,250,0.18))', border: 'var(--w-mono-soft, rgba(96,165,250,0.30))', text: mono('rgba(147,197,253,0.95)') },
  'Visit': { bg: 'var(--w-mono-soft, rgba(251,191,36,0.15))', border: 'var(--w-mono-soft, rgba(251,191,36,0.28))', text: mono('rgba(253,224,71,0.95)') },
  'Bookmark': { bg: 'rgba(var(--w-accent-rgb),0.18)', border: 'rgba(var(--w-accent-rgb),0.34)', text: 'var(--w-accent)' },
  'History': { bg: 'rgb(var(--w-mono-rgb, 255 255 255) / 0.09)', border: FM_BORDER, text: FM_INK_3 },
  'Go to': { bg: 'rgb(var(--w-mono-rgb, 255 255 255) / 0.09)', border: FM_BORDER, text: FM_INK_3 },
};

const Pill = ({ label }) => {
  const tint = PILL_TINTS[label] ?? PILL_TINTS['Go to'];
  return (
    <span style={{
      fontSize: '0.6rem', fontWeight: 600, letterSpacing: '0.04em',
      color: tint.text, background: tint.bg,
      border: `0.5px solid ${tint.border}`,
      borderRadius: 999, padding: '2px 6px',
      flexShrink: 0, whiteSpace: 'nowrap',
    }}>{label}</span>
  );
};
/** The answer row: not part of arrow navigation; a click copies the answer. */
const CalcRow = ({ calc, copied, onCopy, t }) => (
  <Button variant="bare"
    // mousedown only keeps focus in the input: click also comes from the keyboard and assistive tech.
    onMouseDown={e => e.preventDefault()}
    onClick={onCopy}
    aria-label={`${calc.expression} equals ${calc.display}. ${copied ? 'Copied' : 'Copy'}`}
    style={{
      display: 'flex', alignItems: 'baseline', gap: 10, width: '100%',
      padding: '8px 12px', borderRadius: 10, border: 'none', cursor: 'pointer',
      background: 'transparent', textAlign: 'left',
    }}
  >
    <span style={{ fontSize: '0.8rem', color: t.label, flexShrink: 0 }}>=</span>
    <span style={{ flex: 1, fontSize: '1.05rem', fontWeight: 600, color: t.selectedText, fontFamily: "'Google Sans', ui-sans-serif, sans-serif", overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
      {calc.display}
    </span>
    <Pill label={copied ? 'Copied' : (calc.explicit ? 'Enter to copy' : 'Copy')} />
  </Button>
);

const SuggestionsDropdown = ({ calc, calcCopied, onCopyCalc, urlTarget, goToUrl, urlOffset, suggestions, tabResults, siteRows, activeSugg, isHistory, onSelect, onTabSelect, onSiteSelect, onHover, t }) => {
  // Rows in index order: [url?][your sites][tabs][suggestions]
  const tabStart = urlOffset + siteRows.length;
  const suggStart = tabStart + tabResults.length;

  const rowStyle = (active) => ({
    display: 'flex', alignItems: 'center', gap: 10,
    width: '100%', padding: '7px 12px', borderRadius: 10,
    border: 'none', cursor: 'pointer',
    background: active ? t.activeBg : 'transparent',
    transition: 'background 0.1s ease', textAlign: 'left',
  });
  const textStyle = { fontSize: '0.84rem', fontFamily: "'Google Sans', ui-sans-serif, sans-serif", color: t.suggText, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500, flex: 1 };

  return (
    <div
      className="um-sheet"
      style={{
        position: 'absolute',
        top: 'calc(100% + 8px)',
        left: 0, right: 0,
        zIndex: 60,
        background: t.dropBg,
        border: `1px solid ${t.dropBorder}`,
        borderRadius: 16,
        backdropFilter: 'var(--float-blur)',
        WebkitBackdropFilter: 'var(--float-blur)',
        boxShadow: t.dropShadow,
        padding: 6,
        animation: 'fmDropIn 0.16s cubic-bezier(0.16,1,0.3,1) both',
      }}
    >
      {calc && <CalcRow calc={calc} copied={calcCopied} onCopy={onCopyCalc} t={t} />}

      {/* Navigate to URL */}
      {urlTarget && (
        <Button variant="bare"
          onMouseDown={e => { e.preventDefault(); goToUrl(urlTarget); }}
          style={rowStyle(activeSugg === 0)}
          onMouseEnter={() => onHover(0)}
          onMouseLeave={() => onHover(-1)}
        >
          <GlobeIcon size={13} color={t.label} />
          <span style={textStyle}>{urlTarget}</span>
          <Pill label="Go to" />
        </Button>
      )}

      {/* Your sites: bookmarks, top sites and visited pages that match */}
      {siteRows.map((site, k) => (
        <Button variant="bare"
          key={site.url}
          onMouseDown={e => { e.preventDefault(); onSiteSelect(site); }}
          style={rowStyle(activeSugg === urlOffset + k)}
          onMouseEnter={() => onHover(urlOffset + k)}
          onMouseLeave={() => onHover(-1)}
        >
          {site.pill === 'History'
            ? <ClockIcon size={12} color={t.label} />
            : <FaviconIcon url={site.url} size={13} iconMode={site.iconMode || 'favicon'} inTile />}
          <span style={textStyle}>{site.title}</span>
          <Pill label={site.pill} />
        </Button>
      ))}

      {/* Open tabs */}
      {tabResults.map((tab, k) => (
        <Button variant="bare"
          key={tab.id}
          onMouseDown={e => { e.preventDefault(); onTabSelect(tab); }}
          style={rowStyle(activeSugg === tabStart + k)}
          onMouseEnter={() => onHover(tabStart + k)}
          onMouseLeave={() => onHover(-1)}
        >
          {tab.favIconUrl
            ? <img src={tab.favIconUrl} alt="" width={13} height={13} style={{ borderRadius: 2, flexShrink: 0 }} onError={e => { e.currentTarget.style.display = 'none'; }} />
            : <TabIcon size={13} color={t.label} />}
          <span style={textStyle}>{tab.title || tab.url}</span>
          <Pill label="Switch" />
        </Button>
      ))}


      {/* History / autocomplete suggestions */}
      {suggestions.map((s, i) => (
        <Button variant="bare"
          key={s}
          onMouseDown={e => { e.preventDefault(); onSelect(s); }}
          style={rowStyle(activeSugg === suggStart + i)}
          onMouseEnter={() => onHover(suggStart + i)}
          onMouseLeave={() => onHover(-1)}
        >
          {isHistory ? <ClockIcon size={12} color={t.label} /> : <Search size={14} style={{ color: t.label }} />}
          <span style={{ ...textStyle, flex: 'unset' }}>{s}</span>
        </Button>
      ))}
    </div>
  );
};

// ── Main Component ─────────────────────────────────────────────────────────────
export const SearchBar = ({ centerOnDark = true }) => {
  const focusSearchTopSites = useSettingsStore(s => s.focusSearchTopSites ?? true);
  const focusSearchWeb = useSettingsStore(s => s.focusSearchWeb ?? true);

  const [activeSugg, setActiveSugg] = useState(-1);
  const [arrowed, setArrowed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [topSites, setTopSites] = useState([]);
  const [calcCopied, setCalcCopied] = useState(false);

  const { query, setQuery, engineId, engine, handleCycleEngine, suggestions, setSuggestions, tabResults, pageResults, navigate, search, skipNextFetch } = useSearchCore({ withHistory: true, fetchSuggestions: focusSearchWeb, debounceMs: 220 });
  const bookmarks = useSharedBookmarks();

  const inputRef = useRef(null);
  const wrapRef = useRef(null);
  const originalQueryRef = useRef('');  // user's typed query before arrow-nav
  const isArrowNavRef = useRef(false);  // skip reset when arrow nav changes query

  // Reset selection state when user types (not when arrow nav fills the input)
  useEffect(() => {
    setCalcCopied(false);
    if (isArrowNavRef.current) { isArrowNavRef.current = false; return; }
    setArrowed(false);
    setActiveSugg(-1);
  }, [query]);

  const calc = evaluateCalc(query);
  const copyCalc = () => {
    navigator.clipboard?.writeText(calc.copy).then(() => setCalcCopied(true), () => {});
  };

  const t = getTokens(centerOnDark);

  // ── Top sites (fetched once when enabled) ────────────────────────────────────
  useEffect(() => {
    if (!focusSearchTopSites) { setTopSites([]); return; }
    let cancelled = false;
    getTopSites().then((sites) => {
      if (!cancelled) setTopSites(sites.slice(0, 8));
    });
    return () => { cancelled = true; };
  }, [focusSearchTopSites]);

  // ── Close on outside click ───────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // ── Cmd+K → focus this search bar when in Focus Mode ────────────────────────
  useEffect(() => {
    const handler = () => {
      inputRef.current?.focus();
      setFocused(true);
      setSuggestions(getHistory().slice(0, 6));
    };
    globalThis.addEventListener('um:focus_search_bar', handler);
    return () => globalThis.removeEventListener('um:focus_search_bar', handler);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Navigate directly to a URL ───────────────────────────────────────────────
  const goToUrl = useCallback((url) => {
    navigate(url);
    originalQueryRef.current = '';
    setFocused(false); setActiveSugg(-1); setArrowed(false);
  }, [navigate]);

  // ── Submit search ────────────────────────────────────────────────────────────
  const submit = useCallback((q) => {
    if (!q && !query.trim()) return;
    search(q);
    track(TELEMETRY_EVENTS.SEARCH_USED);
    originalQueryRef.current = '';
    setFocused(false);
    setActiveSugg(-1);
    setArrowed(false);
  }, [query, search]);

  // ── Keyboard nav ─────────────────────────────────────────────────────────────
  // Index order: [url?][your sites][tabs][suggestions]
  // Arrowing writes a suggestion into the input, so the rows follow the typed
  // text: they must not move under the selection.
  const typed = arrowed ? originalQueryRef.current : query;
  const urlTarget = detectUrl(typed.trim());
  const urlOffset = urlTarget ? 1 : 0;
  const isHistory = !typed.trim();
  const siteRows = siteRowsFor(typed, { bookmarks, topSites, pages: pageResults });
  const tabStart = urlOffset + siteRows.length;
  const suggStart = tabStart + tabResults.length;
  // totalItems used for arrow nav bounds

  const handleArrowDown = (e) => {
    e.preventDefault();
    if (!arrowed) originalQueryRef.current = query;
    setArrowed(true);
    const total = suggStart + suggestions.length;
    let next;
    if (activeSugg < 0) {
      next = 0;
    } else if (activeSugg >= total - 1) {
      next = -1;
    } else {
      next = activeSugg + 1;
    }
    setActiveSugg(next);
    if (next === -1) {
      skipNextFetch();
      isArrowNavRef.current = true;
      setQuery(originalQueryRef.current);
    } else if (next >= suggStart) {
      skipNextFetch();
      isArrowNavRef.current = true;
      setQuery(suggestions[next - suggStart] ?? originalQueryRef.current);
    }
  };

  const handleArrowUp = (e) => {
    e.preventDefault();
    if (!arrowed) originalQueryRef.current = query;
    setArrowed(true);
    const total = suggStart + suggestions.length;
    let next;
    if (activeSugg < 0) {
      next = total > 0 ? total - 1 : -1;
    } else if (activeSugg === 0) {
      next = -1;
    } else {
      next = activeSugg - 1;
    }
    setActiveSugg(next);
    if (next === -1) {
      skipNextFetch();
      isArrowNavRef.current = true;
      setQuery(originalQueryRef.current);
    } else if (next >= suggStart) {
      skipNextFetch();
      isArrowNavRef.current = true;
      setQuery(suggestions[next - suggStart]);
    }
  };

  const handleEnter = (e) => {
    e.preventDefault();
    // An arrowed row wins. Else "= 1920/2" copies the answer and a sum without "=" searches.
    if ((!arrowed || activeSugg === -1) && calc?.explicit) { copyCalc(); return; }
    if (!arrowed) { submit(); return; }
    if (activeSugg === -1) { submit(); return; }
    if (urlTarget && activeSugg === 0) {
      goToUrl(urlTarget);
    } else if (activeSugg >= urlOffset && activeSugg < tabStart) {
      const site = siteRows[activeSugg - urlOffset];
      if (site) goToUrl(site.url);
    } else if (activeSugg >= tabStart && activeSugg < suggStart) {
      switchToTab(tabResults[activeSugg - tabStart]);
      setFocused(false); setActiveSugg(-1);
    } else if (activeSugg >= suggStart) {
      submit(suggestions[activeSugg - suggStart]);
    }
  };

  const handleEscape = () => {
    skipNextFetch();
    setQuery(originalQueryRef.current);
    setActiveSugg(-1);
    setArrowed(false);
    setFocused(false);
    inputRef.current?.blur();
    setSuggestions([]);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Tab') { e.preventDefault(); handleCycleEngine(); return; }
    if (e.key === 'ArrowDown') { handleArrowDown(e); return; }
    if (e.key === 'ArrowUp') { handleArrowUp(e); return; }
    if (e.key === 'Enter') { handleEnter(e); return; }
    if (e.key === 'Escape') {
      // Stop propagation so this keypress doesn't bubble to the document-level
      // FocusMode listener, which would otherwise exit Focus Mode entirely.
      e.preventDefault();
      e.stopPropagation();
      handleEscape();
    }
  };

  const showDropdown = focused && (
    calc || suggestions.length > 0 || tabResults.length > 0 || urlTarget ||
    siteRows.length > 0
  );

  const pill = focused ? t.pillBgFocused : t.pillBg;

  return (
    <div ref={wrapRef} style={{ position: 'relative', width: '100%', zIndex: 30 }}>
      {/* ── Pill input ── */}
      <div
        style={{
          display: 'flex', alignItems: 'center', height: 54, borderRadius: 999,
          background: `linear-gradient(${pill}, ${pill}) no-repeat, var(--glass-src, none) center / cover no-repeat fixed`,
          border: `1px solid ${focused ? t.pillBorderFoc : t.pillBorder}`,
          boxShadow: focused ? t.shadowFocused : t.shadow,
          transition: 'border-color 0.2s ease, box-shadow 0.25s ease',
        }}
      >
        {/* Engine icon: click or Tab to cycle */}
        <TooltipBtn
          onClick={handleCycleEngine}
          tooltip={`${engine.label}: Tab to switch`}
          style={{
            display: 'flex', alignItems: 'center',
            padding: '0 4px 0 14px', height: '100%',
            background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0,
            opacity: 0.9, transition: 'opacity 0.15s ease',
          }}
        >
          <EngineIcon id={engineId} size={15} />
        </TooltipBtn>

        {/* Divider */}
        <div style={{ width: 1, height: 18, background: t.divider, flexShrink: 0, margin: '0 2px 0 8px' }} />

        {/* Input */}
        <Input
          ref={inputRef}
          type="text"
          id="fm-search"
          name="fm-search"
          value={query}
          onChange={e => { originalQueryRef.current = e.target.value; setQuery(e.target.value); }}
          onFocus={() => {
            setFocused(true);
            if (!query.trim()) setSuggestions(getHistory().slice(0, 6));
          }}
          onKeyDown={handleKeyDown}
          placeholder={`Search with ${engine.label}…`}
          autoComplete="off"
          spellCheck={false}
          className="fm-searchinput"
          style={{
            flex: 1, height: '100%', background: 'none', border: 'none', outline: 'none',
            appearance: 'none', WebkitAppearance: 'none',
            padding: '0 6px', fontSize: '0.9rem',
            fontFamily: "'Google Sans', ui-sans-serif, sans-serif",
            fontWeight: 400, color: t.textColor, WebkitTextFillColor: t.textColor, caretColor: t.caret,
          }}
        />
        <style>{`.fm-searchinput::placeholder { color: ${t.placeholder}; text-shadow: ${t.placeholderShadow}; }`}</style>

        {/* Search submit button */}
        <Button variant="bare"
          type="button"
          className="fm-search-btn"
          style={{ '--btn-bg': t.btnBg, '--btn-hover': t.btnHoverBg }}
          aria-label="Search"
          onClick={() => submit()}
        >
          <Search size={14} style={{ color: t.iconStroke }} />
        </Button>
      </div>

      {/* Always mounted, so a screen reader hears each change. */}
      <span className="um-sr-only" role="status" aria-live="polite">
        {focused && calc ? (calcCopied ? 'Copied' : `${calc.expression} equals ${calc.display}`) : ''}
      </span>

      {/* ── Suggestions dropdown ── */}
      {showDropdown && (
        <SuggestionsDropdown
          calc={calc}
          calcCopied={calcCopied}
          onCopyCalc={copyCalc}
          urlTarget={urlTarget}
          goToUrl={goToUrl}
          urlOffset={urlOffset}
          suggestions={suggestions}
          tabResults={tabResults}
          siteRows={siteRows}
          activeSugg={activeSugg}
          isHistory={isHistory}
          onSelect={submit}
          onTabSelect={(tab) => { switchToTab(tab); setFocused(false); setActiveSugg(-1); setArrowed(false); }}
          onSiteSelect={(site) => goToUrl(site.url)}
          onHover={setActiveSugg}
          t={t}
        />
      )}
    </div>
  );
};
