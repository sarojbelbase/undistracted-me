import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { EngineIcon } from "../../utilities/searchEngines";
import { switchToTab } from "../FocusMode/hooks";
import { useSearchCore } from "../Search";
import { Search } from '../../icons';
import { GlobeIcon } from "../../assets/svg/GlobeIcon";
import { BrowserTabIcon as TabIcon } from "../../assets/svg/BrowserTabIcon";
import { useActiveProfile, useProfilesStore } from "../../profiles/useProfilesStore";
import { useUnread } from "../../mail/useMailStore";
import { mono } from "../../theme/mono";
import { useSettingsStore } from "../../store";
import { useAutoTheme } from "../../hooks/useAutoTheme";
import { resolveAccentHex } from "../../constants/accents";
import { COMMANDS, filterCommands, buildMailCommands, buildProfileCommands } from "./commands";
import { Button } from '../ui/Button';
import { FaviconIcon } from "../ui/FaviconIcon";
import { ClockIcon } from "../../assets/svg/ClockIcon";
import { useSharedBookmarks } from "../../hooks/useSharedBookmarks";
import { siteRowsFor } from "../FocusMode/panels/siteRows";
import { getTopSites } from "../../utilities/index";
import { evaluateCalc } from "../../utilities/calc";

const NO_SITES = Object.freeze([]);

// ── Style helpers ────────────────────────────────────────────────────────────────────────────

const kbdStyle = {
  fontSize: 11, color: "var(--w-ink-5)",
  border: "1px solid var(--card-border)", borderRadius: 6,
  padding: "2px 5px", fontFamily: "inherit", lineHeight: "1.4", flexShrink: 0,
};
const pillStyle = {
  fontSize: 10, fontWeight: 600, letterSpacing: "0.03em",
  color: "var(--w-ink-5)", border: "1px solid var(--card-border)",
  borderRadius: 999, padding: "1.5px 6px", flexShrink: 0, whiteSpace: "nowrap",
};
const sectionLabelStyle = {
  padding: "8px 14px 3px", fontSize: 10, fontWeight: 700,
  letterSpacing: "0.07em", textTransform: "uppercase", color: "var(--w-ink-5)",
};
const cmdDescStyle = {
  fontSize: 11, color: "var(--w-ink-4)", flexShrink: 0, maxWidth: 170,
  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
};
const rowBase = (isActive) => ({
  display: "flex", alignItems: "center", gap: 10,
  padding: "7px 10px", margin: "1px 4px", borderRadius: 8,
  cursor: "pointer", border: "none", width: "calc(100% - 8px)", textAlign: "left",
  background: isActive ? "rgba(var(--w-accent-rgb), 0.10)" : "transparent",
  transition: "background 0.1s ease",
});

const ResultRow = ({ isActive, onRun, onHover, children }) => (
  <Button variant="bare" role="menuitem" onClick={onRun} onMouseEnter={onHover} style={rowBase(isActive)}>
    {children}
  </Button>
);

const ResultText = ({ isActive, children }) => (
  <span style={{ flex: 1, fontSize: 13, color: isActive ? "var(--w-accent)" : "var(--w-ink-2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
    {children}
  </span>
);

// ── CommandPalette ─────────────────────────────────────────────────────────────────────────────

/**
 * Search overlay: opened by Cmd+K / Ctrl+K via useCommandPalette hook.
 *
 * Supports: URL navigation, your sites (bookmarks, top sites and history, see
 * FocusMode/panels/siteRows.js), open-tab switching, web autocomplete
 * suggestions and an inline calculator ("= 1920/2" + Enter copies 960).
 * `/` opens it too.
 * Engine: click the icon or press Tab to cycle Google → DDG → YouTube → Perplexity.
 */
export function CommandPalette({ onClose }) {
  const [activeIdx, setActiveIdx] = useState(-1);
  const [arrowed, setArrowed] = useState(false);
  const inputRef = useRef(null);

  const {
    query, setQuery,
    engineId, engine, handleCycleEngine,
    suggestions, tabResults, pageResults,
    urlTarget, hasQuery,
    navigate, search,
  } = useSearchCore({ debounceMs: 220 });
  const bookmarks = useSharedBookmarks();
  // Top sites follow the same switch as in the Focus Mode search bar.
  const withTopSites = useSettingsStore((s) => s.focusSearchTopSites ?? true);
  const [topSites, setTopSites] = useState(NO_SITES);
  useEffect(() => {
    if (!withTopSites) return undefined;
    let alive = true;
    getTopSites().then((sites) => { if (alive && sites.length) setTopSites(sites.slice(0, 8)); });
    return () => { alive = false; };
  }, [withTopSites]);
  const siteRows = useMemo(
    () => siteRowsFor(query, { bookmarks, topSites: withTopSites ? topSites : NO_SITES, pages: pageResults }),
    [query, bookmarks, topSites, withTopSites, pageResults],
  );

  // Profile commands (P2-08): dynamic switch commands with colour dots, plus
  // the theme resolved so the dot uses the light/dark accent tone.
  const profiles = useProfilesStore((s) => s.profiles);
  const activeId = useProfilesStore((s) => s.activeId);
  const mode = useSettingsStore((s) => s.mode);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });
  const isDark = effectiveMode === "dark";

  const profileCommands = useMemo(
    () => buildProfileCommands(profiles, activeId),
    [profiles, activeId],
  );
  const active = useActiveProfile();
  const unread = useUnread(activeId);
  const mailCommands = useMemo(() => buildMailCommands(active, unread), [active, unread]);

  const calc = useMemo(() => evaluateCalc(query), [query]);
  const [calcCopied, setCalcCopied] = useState(false);
  const copyCalc = useCallback(() => {
    if (!calc) return;
    navigator.clipboard?.writeText(calc.copy).then(() => setCalcCopied(true), () => {});
  }, [calc]);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { setActiveIdx(-1); setArrowed(false); setCalcCopied(false); }, [query]);

  // Commands first (default list on empty query), then web results. The static
  // COMMANDS list is merged with the dynamic profile switch commands so both
  // flow through the same filter and flat keyboard-nav indexing.
  const commandItems = useMemo(
    () => filterCommands(query, [...COMMANDS, ...mailCommands, ...profileCommands]),
    [query, mailCommands, profileCommands],
  );

  // Flat list for keyboard nav: [commands] [sites] [url?] [tabs] [suggestions]
  const flatItems = useMemo(() => {
    const items = [];
    commandItems.forEach(c => items.push({ type: "command", value: c }));
    siteRows.forEach(site => items.push({ type: "site", value: site }));
    if (urlTarget) items.push({ type: "url", value: urlTarget });
    tabResults.forEach(t => items.push({ type: "tab", value: t }));
    suggestions.forEach(s => items.push({ type: "sugg", value: s }));
    return items;
  }, [commandItems, siteRows, urlTarget, tabResults, suggestions]);

  const commandCount = commandItems.length;
  const urlIdx = commandCount + siteRows.length;
  const tabStart = urlIdx + (urlTarget ? 1 : 0);
  const suggStart = tabStart + tabResults.length;

  const runItem = useCallback((item) => {
    if (!item) return;
    if (item.type === "command") { item.value.run(); onClose(); }
    else if (item.type === "site") { navigate(item.value.url); onClose(); }
    else if (item.type === "url") { navigate(item.value); onClose(); }
    else if (item.type === "tab") { switchToTab(item.value); onClose(); }
    else if (item.type === "sugg") { search(item.value); onClose(); }
  }, [navigate, search, onClose]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === "Tab") { e.preventDefault(); handleCycleEngine(); return; }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setArrowed(true);
      setActiveIdx(i => {
        if (flatItems.length === 0) return -1;
        if (i < 0) return 0;
        if (i >= flatItems.length - 1) return -1;
        return i + 1;
      });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setArrowed(true);
      setActiveIdx(i => {
        if (flatItems.length === 0) return -1;
        if (i < 0) return flatItems.length - 1;
        if (i === 0) return -1;
        return i - 1;
      });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (arrowed && activeIdx >= 0 && flatItems[activeIdx]) {
        runItem(flatItems[activeIdx]);
      } else if (calc?.explicit) {
        // "= 1920/2" + Enter copies the answer and keeps the palette open.
        copyCalc();
      } else if (urlTarget) {
        // A URL-looking query should navigate on a bare Enter (omnibox convention).
        navigate(urlTarget); onClose();
      } else if (hasQuery) {
        search(); onClose();
      }
    }
  }, [flatItems, activeIdx, arrowed, runItem, calc, copyCalc, hasQuery, urlTarget, navigate, search, onClose, handleCycleEngine]);

  // Show the results menu when there's a query, or the default command list on empty.
  const showMenu = hasQuery || commandItems.length > 0;

  return (
    <Modal
      onClose={onClose}
      ariaLabel="Search"
      style={{
        width: 540, maxWidth: "calc(100vw - 32px)",
        alignSelf: "flex-start", marginTop: "12vh",
        background: "var(--modal-bg)",
        backdropFilter: "none", WebkitBackdropFilter: "none",
      }}
    >
      {/* ── Input bar ── */}
      <div style={{
        display: "flex", alignItems: "center", gap: 8,
        padding: "8px 12px",
        borderBottom: showMenu ? "1px solid var(--input-border)" : "none",
        minHeight: 44,
      }}>
        <Button variant="bare"
          type="button"
          className="cp-engine-btn"
          onClick={handleCycleEngine}
          title={`${engine.label}: Tab to switch engine`}
          aria-label={`Search engine: ${engine.label}. Click or Tab to change.`}
        >
          <EngineIcon id={engineId} size={15} />
        </Button>

        <div aria-hidden="true" style={{ width: 1, height: 16, background: "var(--card-border)", flexShrink: 0 }} />

        <Input
          ref={inputRef}
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Search with ${engine.label}…`}
          aria-label="Search the web"
          autoComplete="off"
          spellCheck={false}
        />
        <kbd aria-hidden="true" className="um-key-hint" style={kbdStyle}>esc</kbd>
      </div>

      {/* Always mounted, so a screen reader hears each change. */}
      <span className="um-sr-only" role="status" aria-live="polite">
        {calc ? (calcCopied ? "Copied" : `${calc.expression} equals ${calc.display}`) : ""}
      </span>

      {/* ── Results (command list on empty query, then web results) ── */}
      {showMenu && (
        <div role="menu" aria-label="Results" style={{ maxHeight: 340, overflowY: "auto", padding: "3px 0 6px" }}>
          {calc && (
            <Button variant="bare"
              role="menuitem"
              onClick={copyCalc}
              aria-label={`${calc.expression} equals ${calc.display}. ${calcCopied ? "Copied" : "Copy"}`}
              style={{ ...rowBase(false), alignItems: "baseline" }}
            >
              <span style={{ fontSize: 12, color: "var(--w-ink-4)", flexShrink: 0 }}>=</span>
              <span style={{ flex: 1, fontSize: 16, fontWeight: 600, color: "var(--w-ink-1)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{calc.display}</span>
              <span style={pillStyle}>{calcCopied ? "Copied" : (calc.explicit ? "Enter to copy" : "Copy")}</span>
            </Button>
          )}
          {commandItems.length > 0 && (
            <>
              <div aria-hidden="true" style={sectionLabelStyle}>Commands</div>
              {commandItems.map((cmd, k) => {
                const Icon = cmd.icon;
                const label = cmd.getLabel ? cmd.getLabel() : cmd.label;
                return (
                  <ResultRow key={cmd.id} isActive={activeIdx === k} onRun={() => runItem(flatItems[k])} onHover={() => setActiveIdx(k)}>
                    <span style={{ color: activeIdx === k ? "var(--w-accent)" : "var(--w-ink-4)", flexShrink: 0, display: "flex" }}>
                      {cmd.color
                        ? <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: mono(resolveAccentHex(cmd.color, isDark)) }} />
                        : <Icon size={13} />}
                    </span>
                    <ResultText isActive={activeIdx === k}>{label}</ResultText>
                    {cmd.description && <span style={cmdDescStyle}>{cmd.description}</span>}
                  </ResultRow>
                );
              })}
            </>
          )}

          {siteRows.length > 0 && (
            <>
              <div aria-hidden="true" style={sectionLabelStyle}>Your sites</div>
              {siteRows.map((site, i) => {
                const idx = commandCount + i;
                return (
                  <ResultRow key={site.url} isActive={activeIdx === idx} onRun={() => runItem(flatItems[idx])} onHover={() => setActiveIdx(idx)}>
                    <span style={{ color: "var(--w-ink-4)", flexShrink: 0, display: "flex" }}>
                      {site.pill === "History"
                        ? <ClockIcon size={13} />
                        : <FaviconIcon url={site.url} size={13} iconMode={site.iconMode || "favicon"} inTile />}
                    </span>
                    <ResultText isActive={activeIdx === idx}>{site.title}</ResultText>
                    <span style={pillStyle}>{site.pill}</span>
                  </ResultRow>
                );
              })}
            </>
          )}

          {urlTarget && (
            <ResultRow isActive={activeIdx === urlIdx} onRun={() => runItem(flatItems[urlIdx])} onHover={() => setActiveIdx(urlIdx)}>
              <span style={{ color: activeIdx === urlIdx ? "var(--w-accent)" : "var(--w-ink-4)", flexShrink: 0, display: "flex" }}><GlobeIcon size={13} /></span>
              <ResultText isActive={activeIdx === urlIdx}>{urlTarget}</ResultText>
              <span style={pillStyle}>Go to</span>
            </ResultRow>
          )}

          {tabResults.map((tab, k) => {
            const idx = tabStart + k;
            return (
              <ResultRow key={tab.id} isActive={activeIdx === idx} onRun={() => runItem(flatItems[idx])} onHover={() => setActiveIdx(idx)}>
                {tab.favIconUrl
                  ? <img src={tab.favIconUrl} alt="" width={13} height={13} style={{ borderRadius: 2, flexShrink: 0 }} onError={e => { e.currentTarget.style.display = "none"; }} />
                  : <span style={{ color: "var(--w-ink-4)", flexShrink: 0, display: "flex" }}><TabIcon size={13} /></span>}
                <ResultText isActive={activeIdx === idx}>{tab.title || tab.url}</ResultText>
                <span style={pillStyle}>Switch</span>
              </ResultRow>
            );
          })}

          {suggestions.length > 0 && (
            <>
              <div aria-hidden="true" style={sectionLabelStyle}>Suggestions</div>
              {suggestions.map((s, i) => {
                const idx = suggStart + i;
                return (
                  <ResultRow key={s} isActive={activeIdx === idx} onRun={() => runItem(flatItems[idx])} onHover={() => setActiveIdx(idx)}>
                    <span style={{ color: activeIdx === idx ? "var(--w-accent)" : "var(--w-ink-4)", flexShrink: 0, display: "flex" }}><Search size={13} /></span>
                    <ResultText isActive={activeIdx === idx}>{s}</ResultText>
                  </ResultRow>
                );
              })}
            </>
          )}

          {hasQuery && !calc && !urlTarget && siteRows.length === 0 && tabResults.length === 0 && suggestions.length === 0 && (
            <div style={{ padding: "24px 14px", textAlign: "center", fontSize: 13, color: "var(--w-ink-4)" }}>
              Press Enter to search “{query}”
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
