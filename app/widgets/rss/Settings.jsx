/**
 * RSS Feed Settings panel: rendered inside BaseWidget's settings modal.
 *
 * Source mode (explicit):
 *   "presets" : pick from curated preset feeds (default)
 *   "custom"  : manage your own feeds via OPML import/export
 *
 * These are mutually exclusive modes so the UX is unambiguous.
 */

import { useState, useCallback } from "react";
import { PRESET_FEEDS, PRESET_CATEGORIES, DEFAULT_ACTIVE_IDS } from "./utils";
import { VIEW_MODES } from "./constants";
import { RSS_COPY as copy } from "./copy";
import { OPMLImport } from "./OPMLImport";
import { parseOPML, generateOPML, generateSampleOPML, downloadFile } from "./opmlParser";
import { todayStr } from "../../utilities";
import { PillButton } from "../../components/ui/PillButton";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { ConfirmButton } from "../../components/ui/ConfirmButton";
import { Button } from "../../components/ui/Button";
import { Checkbox } from "../../components/ui/Checkbox";
import { Download, FileEarmarkArrowDown, Upload, ExclamationTriangle } from '../../icons';
import { DialogBody } from '../../components/ui/StepDialog';

export const Settings = ({
  activeFeedIds = DEFAULT_ACTIVE_IDS,
  onChangeActiveFeedIds,
  customFeeds = [],
  onChangeCustomFeeds,
  sourceMode = "presets",
  onChangeSourceMode,
  viewMode = "marquee",
  onChangeViewMode,
  onClose: _onClose,
}) => {
  // ── OPML import state (lifted from OPMLImport so preview renders full-width) ──
  const [parsed, setParsed] = useState(null);   // { feeds, error } | null
  const [selected, setSelected] = useState({});

  const resetImport = useCallback(() => { setParsed(null); setSelected({}); }, []);

  const handleFileSelected = useCallback(async (file) => {
    if (!file) return;
    resetImport();
    let content;
    try { content = await file.text(); }
    catch { setParsed({ feeds: [], error: "read" }); return; }
    const result = parseOPML(content);
    setParsed(result);
    if (result.feeds.length) {
      setSelected(Object.fromEntries(result.feeds.map((f) => [f.url, true])));
    }
  }, [resetImport]);

  const toggleParsedFeed = useCallback((url) => {
    setSelected((prev) => ({ ...prev, [url]: !prev[url] }));
  }, []);

  const toggleAllParsed = useCallback(() => {
    if (!parsed?.feeds) return;
    const allSelected = parsed.feeds.every((f) => selected[f.url]);
    setSelected(Object.fromEntries(parsed.feeds.map((f) => [f.url, !allSelected])));
  }, [parsed, selected]);

  const handleImportParsed = useCallback(() => {
    if (!parsed?.feeds?.length) return;
    const selectedUrls = new Set(Object.entries(selected).filter(([, v]) => v).map(([k]) => k));
    const toImport = parsed.feeds.filter((f) => selectedUrls.has(f.url));
    if (!toImport.length) return;
    const existingUrls = new Set(customFeeds.map((f) => f.url));
    const newFeeds = toImport.filter((f) => !existingUrls.has(f.url) && f.valid);
    if (newFeeds.length) {
      onChangeCustomFeeds([...customFeeds, ...newFeeds.map((f) => ({ label: f.label, url: f.url, active: true }))]);
    }
    resetImport();
  }, [parsed, selected, customFeeds, onChangeCustomFeeds, resetImport]);

  const selectedCount = Object.values(selected).filter(Boolean).length;
  const allSelected = parsed?.feeds?.length > 0 && parsed.feeds.every((f) => selected[f.url]);
  const feedCount = parsed?.feeds?.length ?? 0;

  // ── Export OPML ──────────────────────────────────────────────────────────
  const handleExportOPML = () => {
    if (!customFeeds.length) return;
    const content = generateOPML(customFeeds);
    downloadFile(content, `rss_feeds_${todayStr()}.opml`, 'text/xml');
  };

  // ── Sample OPML ─────────────────────────────────────────────────────────
  const handleSampleOPML = () => {
    const content = generateSampleOPML();
    downloadFile(content, 'sample_feeds.opml', 'text/xml');
  };

  // ── Clear all custom feeds ──────────────────────────────────────────────
  const handleClearAll = () => {
    onChangeCustomFeeds([]);
  };

  // ── Preset toggle ──────────────────────────────────────────────────────────
  const togglePreset = (id) => {
    const next = activeFeedIds.includes(id)
      ? activeFeedIds.filter((x) => x !== id)
      : [...activeFeedIds, id];
    if (next.length === 0) return;
    onChangeActiveFeedIds(next);
  };

  // ── Custom feed toggle ────────────────────────────────────────────────────
  const toggleCustom = (url) => {
    onChangeCustomFeeds(
      customFeeds.map((f) => (f.url === url ? { ...f, active: !f.active } : f)),
    );
  };

  // ── JSON import ────────────────────────────────────────────────────────────
  return (
    <DialogBody>
      {/* ── Layout / view mode ── */}
      <SegmentedControl
        label={copy.layout.label}
        options={VIEW_MODES}
        value={viewMode}
        onChange={onChangeViewMode}
      />

      {/* ── Source mode selector ── */}
      <div className="flex flex-col gap-3">
        <SegmentedControl
          label={copy.sources.label}
          options={copy.sources.options}
          value={sourceMode}
          onChange={onChangeSourceMode}
        />

        {/* ── PRESETS panel ── */}
        {sourceMode === "presets" && (
          <div className="flex flex-col gap-3">
            {PRESET_CATEGORIES.map((cat) => {
              const feeds = PRESET_FEEDS.filter((f) => f.category === cat.id);
              return (
                <div key={cat.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-1">
                    <span
                      style={{
                        fontSize: "0.5625rem",
                        fontWeight: 700,
                        letterSpacing: "0.08em",
                        textTransform: "uppercase",
                        color: "var(--w-ink-5)",
                      }}
                    >
                      {cat.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {feeds.map((src) => (
                      <PillButton
                        key={src.id}
                        variant="chip"
                        active={activeFeedIds.includes(src.id)}
                        onClick={() => togglePreset(src.id)}
                      >
                        {src.label}
                      </PillButton>
                    ))}
                  </div>
                </div>
              );
            })}
            {activeFeedIds.length === 1 && (
              <p className="text-[11px] leading-snug" style={{ color: "var(--w-ink-4)" }}>
                {copy.sources.last}
              </p>
            )}
          </div>
        )}

        {/* ── CUSTOM panel ── */}
        {sourceMode === "custom" && (
          <div className="flex flex-col gap-3">
            {/* Feed chips: same style as presets, click to toggle */}
            {customFeeds.length > 0 && (
              <>
                <div className="flex items-center gap-1">
                  <p style={{ fontSize: "0.5625rem", fontWeight: 600, letterSpacing: "0.07em", textTransform: "uppercase", color: "var(--w-ink-5)" }}>
                    {copy.feeds.title}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {customFeeds.map((feed) => (
                    <PillButton
                      key={feed.url}
                      variant="chip"
                      active={feed.active !== false}
                      onClick={() => toggleCustom(feed.url)}
                    >
                      {feed.label}
                    </PillButton>
                  ))}
                </div>
              </>
            )}

            {/* Empty state: shown when no feeds */}
            {customFeeds.length === 0 && (
              <div
                style={{
                  borderRadius: 8,
                  background: "rgba(0,0,0,0.02)",
                  border: "1px dashed rgba(0,0,0,0.12)",
                  padding: "1.25rem 1rem",
                  textAlign: "center",
                }}
              >
                <p style={{ fontSize: "0.6875rem", color: "var(--w-ink-4)", lineHeight: 1.5 }}>
                  {copy.feeds.empty}
                </p>
              </div>
            )}

            {/* ── Divider ─────────────────────────────────────────────── */}
            <div style={{ height: 1, background: "var(--w-divider)" }} />

            {/* ── Data section (matching expense tracker pattern) ──────── */}
            <div className="flex flex-col gap-2.5">
              {/* Header */}
              <div className="flex items-center justify-between">
                <span className="w-label">{copy.data.title}</span>
              </div>

              {/* Button row: Export OPML + Import OPML */}
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  size="md"
                  onClick={handleExportOPML}
                  disabled={!customFeeds.length}
                  style={{ flex: 1 }}
                >
                  <Download size={13} />
                  {copy.data.export}
                </Button>
                <OPMLImport onFileSelected={handleFileSelected} />
              </div>

              {/* ── Import preview (full-width, below buttons) ──────────── */}
              {parsed?.error && (
                <div style={{ borderRadius: 8, background: "color-mix(in srgb, var(--w-danger) 8%, transparent)", border: "1px solid color-mix(in srgb, var(--w-danger) 20%, transparent)", padding: "0.5rem 0.75rem" }}>
                  <p style={{ fontSize: "0.5625rem", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--w-danger)", marginBottom: "0.2rem" }}>{copy.error.title}</p>
                  <p style={{ fontSize: "0.6875rem", color: "var(--w-danger)", lineHeight: 1.5, opacity: 0.85 }}>{copy.error[parsed.error]}</p>
                </div>
              )}

              {feedCount > 0 && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span style={{ fontSize: "0.5625rem", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--w-ink-4)" }}>
                      {copy.found(feedCount)}
                    </span>
                    <Button variant="bare" type="button" onMouseDown={(e) => e.stopPropagation()} onClick={toggleAllParsed}
                      style={{ fontSize: "0.5625rem", fontWeight: 500, color: "var(--w-ink-4)", background: "none", border: "none", cursor: "pointer", padding: 0 }}>
                      {allSelected ? copy.selectNone : copy.selectAll}
                    </Button>
                  </div>
                  <div className="flex flex-col gap-0.5 max-h-36 overflow-y-auto" style={{ borderRadius: 8, border: "1px solid var(--w-divider)", background: "rgba(0,0,0,0.02)", padding: "0.25rem" }}>
                    {parsed.feeds.map((feed) => {
                      const isExisting = customFeeds.some((cf) => cf.url === feed.url);
                      return (
                        <label key={feed.url} className="flex items-center gap-2 cursor-pointer rounded-md"
                          style={{ padding: "0.25rem 0.5rem", opacity: isExisting ? 0.45 : 1, transition: "background 0.1s ease" }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(0,0,0,0.04)"; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                          <Checkbox checked={!!selected[feed.url]} onChange={() => toggleParsedFeed(feed.url)} disabled={isExisting} />
                          <div className="flex-1 min-w-0 flex items-center gap-1">
                            <span style={{ fontSize: "0.6875rem", color: "var(--w-ink-2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{feed.label}</span>
                            {!feed.valid && <ExclamationTriangle size={10} style={{ color: "var(--w-amber, #d97706)", flexShrink: 0 }} title={copy.badLink} />}
                            {isExisting && <span style={{ fontSize: "0.5625rem", color: "var(--w-ink-5)", flexShrink: 0 }}>{copy.already}</span>}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                  <Button variant="bare" type="button" onMouseDown={(e) => e.stopPropagation()} onClick={handleImportParsed} disabled={selectedCount === 0}
                    className="flex items-center gap-1.5 self-start rounded-md"
                    style={{
                      fontSize: "0.6875rem", fontWeight: 600, padding: "0.3rem 0.75rem",
                      color: selectedCount > 0 ? "var(--w-accent-fg)" : "var(--w-ink-5)",
                      background: selectedCount > 0 ? "var(--w-accent)" : "rgba(0,0,0,0.06)",
                      border: "1px solid transparent", cursor: selectedCount > 0 ? "pointer" : "default",
                      transition: "opacity 0.15s ease", opacity: selectedCount > 0 ? 1 : 0.5
                    }}>
                    <Upload size={11} />
                    {copy.add(selectedCount)}
                  </Button>
                </div>
              )}

              {/* Footer actions */}
              <div
                className="flex items-center justify-center rounded-lg px-3 py-2 gap-3 flex-wrap"
                style={{ background: "rgba(0,0,0,0.02)" }}
              >
                <Button variant="bare"
                  type="button"
                  onClick={handleSampleOPML}
                  className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer transition-opacity hover:opacity-70"
                  style={{ color: "var(--w-ink-3)", background: "none", border: "none" }}
                >
                  <FileEarmarkArrowDown size={11} />
                  {copy.data.example}
                </Button>
                {customFeeds.length > 0 && (
                  <>
                    <span className="text-[11px] font-medium" style={{ color: "var(--w-ink-5)" }}>|</span>
                    <ConfirmButton onConfirm={handleClearAll} label={copy.data.clearAria} danger className="text-[11px] font-semibold">
                      {copy.data.clear}
                    </ConfirmButton>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </DialogBody>
  );
};



