import { useState, useEffect, useRef, useMemo, useId } from 'react';
import { useWidgetSize } from '../WidgetSizeContext';
import { BaseWidget } from '../BaseWidget';
import { useWidgetSettings } from '../useWidgetSettings';
import { Settings } from './Settings';
import { buildSparklinePaths, priceStats, fmtPrice, fmtSignedAmount, fmtOHL, displaySymbol, holdingPnl } from './utils';
import { WIDGET_SETTINGS_DEFAULTS } from '../../constants/defaults.js';
import config from './config';
import { useStocks } from './useStocks';
import { useAgeLabel } from '../../hooks/useAgeLabel';
import { TooltipBtn } from '../../components/ui/TooltipBtn';
import { ExpandButton } from '../../components/ui/ExpandButton';
import { ExpandedView } from './Expanded/ExpandedView';
import { BaseSettingsModal } from '../BaseSettingsModal';
import { EmptyFace } from '../weather/EmptyFace';
import { GraphUp } from '../../icons';

const DEFAULT_STOCK_SETTINGS = WIDGET_SETTINGS_DEFAULTS.stock;

const DIR_COLOR = {
  up: 'var(--w-success)',
  down: 'var(--w-danger)',
  flat: 'var(--w-ink-4)',
};


// ── Shared bits ────────────────────────────────────────────────────────────────
const clip1 = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 };
const INK_MUTED = 'var(--w-ink-5)';

// xs 1x1 glance · strip 2x1 · wide 3x2 · card 2x2 (and anything else)
const faceFor = (cols, rows) => {
  if (cols === 1 && rows === 1) return 'xs';
  if (rows === 1) return 'strip';
  if (cols >= 3) return 'wide';
  return 'card';
};

// How many watchlist rows a face can hold without clipping or cramping one.
const ROW_CAPACITY = { xs: 1, strip: 2, card: 3, wide: 3 };

const Bone = ({ width, height = '0.9rem', className = '', style }) => (
  <div className={`stk-bone ${className}`} style={{ width, height, ...style }} />
);

const Arrow = ({ dir, dead, size = 7 }) => (
  <svg width={size} height={size} viewBox="0 0 8 8" fill="currentColor" aria-hidden="true" style={{ opacity: dead ? 0.3 : 1, flexShrink: 0 }}>
    {!dead && dir === 'up'
      ? <polygon points="4,0 8,8 0,8" />
      : !dead && dir === 'down'
        ? <polygon points="0,0 8,0 4,8" />
        : <rect x="0" y="3" width="8" height="2" rx="1" />}
  </svg>
);

const pctText = (stats) => `${stats.pct > 0 ? '+' : ''}${stats.pct.toFixed(2)}%`;

// Skeletons keep each face's silhouette so the card does not jump on load.
const FaceSkeleton = ({ face, count }) => {
  if (count > 1 && face !== 'xs') {
    return (
      <div className="flex flex-col flex-1 min-h-0">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className={`flex-1 min-h-0 flex items-center justify-between px-3 animate-pulse`} style={{ borderBottom: i < count - 1 ? '1px solid var(--w-divider)' : 'none' }}>
            <div className="flex flex-col gap-1.5">
              <Bone width="2.6rem" height="0.6rem" />
              <Bone width="3.4rem" height="0.85rem" />
            </div>
            <Bone width="2.6rem" height="0.7rem" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 px-3 py-3 animate-pulse">
      <Bone width="2.8rem" height="0.65rem" />
      <Bone width={face === 'xs' ? '4rem' : '6rem'} height={face === 'xs' ? '1.2rem' : '1.7rem'} />
      <Bone width="3.5rem" height="0.7rem" />
    </div>
  );
};

// ── Sparkline ──────────────────────────────────────────────────────────────────
// Edge-to-edge SVG. `height` is the viewBox height (px) for fixed-height uses;
// `fill` stretches it to its parent instead (strip face).
// When `dead` is true it renders a flat baseline along the bottom edge.
const Sparkline = ({ prices, dir, dead = false, height = 56, fill = false }) => {
  const svgRef = useRef(null);
  const [vw, setVw] = useState(200);
  const VH = height;
  const color = dead ? 'var(--w-ink-5)' : DIR_COLOR[dir];

  useEffect(() => {
    if (!svgRef.current) return;
    const obs = new ResizeObserver(([entry]) => {
      setVw(entry.contentRect.width || 200);
    });
    obs.observe(svgRef.current);
    return () => obs.disconnect();
  }, []);

  const baseY = VH - 1;
  const deadLine = `M0,${baseY} L${vw},${baseY}`;
  const deadArea = `${deadLine} L${vw},${VH} L0,${VH} Z`;

  const { line, area } = useMemo(
    () => (dead ? { line: deadLine, area: deadArea } : buildSparklinePaths(prices, vw, VH)),
    [dead, deadLine, deadArea, prices, vw, VH],
  );
  const gradId = `sg-${useId().replace(/:/g, '')}-${dead ? 'dead' : dir}`;

  return (
    <svg
      ref={svgRef}
      width="100%"
      height={fill ? '100%' : VH}
      viewBox={`0 0 ${vw} ${VH}`}
      preserveAspectRatio="none"
      overflow="visible"
      style={{ display: 'block' }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={dead ? 0.06 : 0.25} />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {area && <path d={area} fill={`url(#${gradId})`} />}
      {line && (
        <path
          d={line}
          fill="none"
          stroke={color}
          strokeWidth={dead ? 1 : 1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={dead ? '3 4' : undefined}
          opacity={dead ? 0.35 : 1}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
};

// ── Watchlist rows ─────────────────────────────────────────────────────────────

// 2x1: one line per symbol, no header: symbol, price, change.
const CompactRow = ({ sym, data, isLast }) => {
  const isDead = !data;
  const stats = data ? priceStats(data) : null;
  const color = stats ? DIR_COLOR[stats.dir] : INK_MUTED;
  return (
    <div
      style={{ borderBottom: isLast ? 'none' : '1px solid var(--w-divider)', flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', gap: 6, padding: '0 12px' }}
    >
      <span className={`stk-row__symbol${isDead ? ' stk-row__symbol--dead' : ' stk-row__symbol--live'}`} style={{ width: '3rem', flexShrink: 0 }}>
        {displaySymbol(sym)}
      </span>
      <span className="tabular-nums" style={{ ...clip1, flex: 1, textAlign: 'right', fontSize: '0.88rem', fontWeight: 600, color: isDead ? INK_MUTED : 'var(--w-ink-1)' }}>
        {data ? fmtPrice(data.ltp) : '-'}
      </span>
      <span className="tabular-nums" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 3, fontSize: '0.72rem', fontWeight: 600, color }}>
        <Arrow dir={stats?.dir} dead={isDead} />
        {isDead ? '-' : pctText(stats)}
      </span>
    </div>
  );
};

// 2x2 and 3x2: symbol and price, sparkline, change. Sparklines grow on wide.
const FullRow = ({ sym, data, holdings, isLast, wide }) => {
  const isDead = !data;
  const stats = data ? priceStats(data) : null;
  const color = stats ? DIR_COLOR[stats.dir] : INK_MUTED;
  const pnl = holdingPnl(holdings, data?.ltp);
  const hasHoldings = pnl.totalUnits > 0 && data;
  const pnlColor = hasHoldings
    ? pnl.pnl > 0 ? 'var(--w-success)' : pnl.pnl < 0 ? 'var(--w-danger)' : 'var(--w-ink-4)'
    : INK_MUTED;
  return (
    <div
      style={{
        borderBottom: isLast ? 'none' : '1px solid var(--w-divider)',
        flex: '1 1 0',
        maxHeight: '4.6rem',
        minHeight: 0,
        display: 'grid',
        gridTemplateColumns: wide ? 'minmax(0, 1fr) minmax(0, 1.1fr) 5.4rem' : 'minmax(0, 1fr) minmax(0, 0.62fr) 4.6rem',
        alignItems: 'center',
        columnGap: 12,
        padding: '0 12px',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
        <span className={`stk-row__symbol${isDead ? ' stk-row__symbol--dead' : ' stk-row__symbol--live'}`}>
          {displaySymbol(sym)}
        </span>
        <span className={`stk-row__price${isDead ? ' stk-row__price--dead' : ' stk-row__price--live'}`} style={{ ...clip1, display: 'block' }}>
          {data ? fmtPrice(data.ltp) : '-'}
        </span>
        {hasHoldings && (
          <span className="stk-row__holding" style={{ ...clip1, display: 'block', color: pnlColor }}>
            {fmtPrice(pnl.avgCost)} · {fmtSignedAmount(pnl.pnl)}
          </span>
        )}
      </div>
      <div style={{ height: wide ? 38 : 30, minWidth: 0 }}>
        <Sparkline prices={data?.prices ?? []} dir={stats?.dir ?? 'flat'} dead={isDead} height={30} fill />
      </div>
      <span className="tabular-nums" style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 3, fontSize: '0.72rem', fontWeight: 600, color }}>
        <Arrow dir={stats?.dir} dead={isDead} />
        {isDead ? '-' : pctText(stats)}
      </span>
    </div>
  );
};


export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, DEFAULT_STOCK_SETTINGS);
  const { symbols = [], holdings = {} } = settings;
  const [expanded, setExpanded] = useState(false);

  // Rewrite one symbol's buy lots (taxes/fees excluded by design). An empty
  // result drops the symbol's entry so no stale empty holdings are kept.
  const updateLots = (symbol, fn) => {
    const lots = fn(holdings[symbol]?.lots ?? []);
    const next = { ...holdings };
    if (lots.length > 0) next[symbol] = { lots };
    else delete next[symbol];
    updateSetting('holdings', next);
  };
  const addHolding = (symbol, lot) => updateLots(symbol, (lots) => [...lots, lot]);
  const editHolding = (symbol, index, lot) =>
    updateLots(symbol, (lots) => lots.map((l, i) => (i === index ? lot : l)));
  const removeHolding = (symbol, index) =>
    updateLots(symbol, (lots) => lots.filter((_, i) => i !== index));

  // Shared stocks hook: serves chart data from the shared DataHub.
  // Same hook used by Focus Mode, so data is shared across contexts.
  const { stocks, refresh, updatedAt } = useStocks();

  // Derive chartMap + loading from the shared hook output
  const { chartMap, loading } = useMemo(() => {
    const map = {};
    let anyLoading = false;
    for (const s of stocks) {
      if (s.data === null) { anyLoading = true; map[s.sym] = null; }
      else if (s.data === 'error') { map[s.sym] = null; }
      else { map[s.sym] = s.data; }
    }
    return { chartMap: map, loading: anyLoading };
  }, [stocks]);

  // Refresh timestamp comes straight from the DataHub (stamped when the data
  // was actually fetched), not "when this component first painted it". This
  // keeps the age label honest ("15m ago" for SW-prefetched data, not "just now").
  const hasData = stocks.some((s) => s.data && s.data !== 'error');
  const refreshedAt = hasData ? updatedAt : null;

  const ageLabel = useAgeLabel(refreshedAt);

  // "No data + fetch failed" state: configured symbols exist, nothing loaded,
  // and the last refresh errored. Show a Retry affordance instead of a stale
  // age label (refreshedAt is only set once real data arrives and is never
  // cleared, so a later failure would otherwise keep showing "32m ago").
  const showRetry = symbols.length > 0 && !loading && !hasData;

  const cardRef = useRef(null);
  const { cols, rows } = useWidgetSize();
  const face = faceFor(cols, rows);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Show the skeleton until the first batch of real data has arrived. Covers
  // both the pre-hook frame (stocks still `[]`) and the in-flight fetch
  // (stocks entries with `data === null`).
  const isFirstLoad = symbols.length > 0 && !refreshedAt && (loading || stocks.length === 0);
  const isSingle = symbols.length <= 1;
  const primarySym = symbols[0];
  // Single-symbol faces and the 1x1 glance of a watchlist read the first symbol.
  const chart = chartMap[primarySym] ?? null;
  const stats = chart ? priceStats(chart) : null;
  const isDead = loading || !primarySym || !chart;
  const color = stats ? DIR_COLOR[stats.dir] : 'var(--w-ink-3)';
  const inkMuted = INK_MUTED;

  // Price type scales with the card and shrinks for long numbers so it never clips.
  const priceLen = chart ? fmtPrice(chart.ltp).length : 8;
  const lenScale = 8 / Math.max(8, priceLen);

  const ohlSize = '0.65rem';

  const settingsContent = (onClose) => (
    <Settings symbols={symbols} onChange={updateSetting} onClose={onClose} />
  );

  const settingsModal = settingsOpen && (
    <BaseSettingsModal title={config.title} onClose={() => setSettingsOpen(false)}>
      {settingsContent(() => setSettingsOpen(false))}
    </BaseSettingsModal>
  );

  // Shared expanded view: portal-backed (Modal), so it renders the same from
  // either the single or list face.
  const expandedView = expanded && (
    <ExpandedView
      symbols={symbols}
      holdings={holdings}
      chartMap={chartMap}
      onClose={() => setExpanded(false)}
      onAddHolding={addHolding}
      onEditHolding={editHolding}
      onRemoveHolding={removeHolding}
      settings={{ content: settingsContent, title: 'Stocks' }}
    />
  );

  // Left cluster: symbol (or Watchlist label) plus the age label, or Retry
  // where the age label sits when the last fetch failed. Never both.
  const AgeOrRetry = showRetry ? (
    <button
      type="button"
      className="stk-retry-label"
      onClick={refresh}
      aria-label="Retry loading stocks"
    >
      Retry
    </button>
  ) : (
    ageLabel && <span className="stk-age-label">{ageLabel}</span>
  );

  // Right cluster: refresh first, expand rightmost (matches every other
  // widget). Refresh stays always visible: it is a data action, not clutter.
  const HeaderActions = (
    <div className="flex items-center gap-1.5">
      {/* Tight header: negative margins keep the 28px hit area from growing the row */}
      <ExpandButton label="Open holdings" onClick={() => setExpanded(true)} className="-my-1.5" />
      <TooltipBtn
        tooltip={showRetry ? 'Retry' : ageLabel ? `Refresh (updated ${ageLabel})` : 'Refresh'}
        onClick={refresh}
        disabled={loading}
        aria-label={showRetry ? 'Retry' : ageLabel ? `Refresh (last updated ${ageLabel})` : 'Refresh'}
        className={`flex items-center justify-center rounded-full transition-opacity hover:opacity-70 active:opacity-40 ${loading ? 'animate-spin' : ''}`}
        style={{ color: inkMuted }}
      >
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M13.5 8a5.5 5.5 0 1 1-1.07-3.3" />
          <polyline points="12 2 13.5 4.7 10.8 5.5" />
        </svg>
      </TooltipBtn>
    </div>
  );

  const shell = (children) => (
    <BaseWidget
      ref={cardRef}
      className="flex flex-col overflow-hidden"
      settingsContent={settingsContent}
      settingsTitle={config.title}
      onRemove={onRemove}
    >
      {children}
      {expandedView}
      {settingsModal}
    </BaseWidget>
  );

  // ── Empty: nothing to track yet ──────────────────────────────────────────────
  if (symbols.length === 0) {
    return shell(
      <div className="flex flex-col flex-1 min-h-0" style={{ padding: face === 'xs' ? 8 : rows === 1 ? 12 : 16 }}>
        <EmptyFace
          cols={cols}
          rows={rows}
          icon={<GraphUp size={face === 'xs' ? 16 : 18} />}
          line="Add a symbol"
          verb="Add symbol"
          actionLabel="Add symbol"
          onAction={() => setSettingsOpen(true)}
        />
      </div>,
    );
  }

  // ── 1x1 glance: first symbol, price, change ──────────────────────────────────
  if (face === 'xs') {
    return shell(
      isFirstLoad ? <FaceSkeleton face="xs" /> : (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '10px 10px 9px' }}>
          <span className={`stk-header-symbol${isDead ? ' stk-header-symbol--dead' : ' stk-header-symbol--live'}`} style={{ ...clip1, fontSize: '0.7rem' }}>
            {displaySymbol(primarySym)}
          </span>
          <span
            className="font-semibold leading-none tabular-nums"
            style={{ ...clip1, fontSize: `calc(24cqw * ${lenScale} * 0.8)`, color: isDead ? inkMuted : 'var(--w-ink-1)' }}
          >
            {chart ? fmtPrice(chart.ltp) : '-'}
          </span>
          <span className="tabular-nums" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', fontWeight: 600, color: isDead ? inkMuted : color }}>
            <Arrow dir={stats?.dir} dead={isDead} size={8} />
            {isDead ? '-' : pctText(stats)}
          </span>
        </div>
      ),
    );
  }

  // ── Watchlist (2 or 3 symbols) ───────────────────────────────────────────────
  if (!isSingle) {
    const visible = symbols.slice(0, ROW_CAPACITY[face]);
    return shell(
      <>
        {face !== 'strip' && (
          <div className="flex items-center justify-between px-3 pt-2 pb-1 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="stk-list-header-label">Watchlist</span>
              {AgeOrRetry}
            </div>
            {HeaderActions}
          </div>
        )}
        <div className="flex flex-col flex-1 min-h-0" style={{ justifyContent: 'center' }}>
          {isFirstLoad ? (
            <FaceSkeleton face={face} count={visible.length} />
          ) : visible.map((sym, i) => {
            const data = loading ? null : chartMap[sym];
            const last = i === visible.length - 1;
            return face === 'strip'
              ? <CompactRow key={sym} sym={sym} data={data} isLast={last} />
              : <FullRow key={sym} sym={sym} data={data} holdings={holdings[sym]?.lots ?? holdings[sym]} isLast={last} wide={face === 'wide'} />;
          })}
        </div>
      </>,
    );
  }

  // ── 2x1 strip: symbol, price and change left; sparkline right ────────────────
  if (face === 'strip') {
    return shell(
      isFirstLoad ? <FaceSkeleton face="strip" /> : (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', gap: 14, padding: '10px 14px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0, flexShrink: 0, maxWidth: '58%' }}>
            <span className={`stk-header-symbol${isDead ? ' stk-header-symbol--dead' : ' stk-header-symbol--live'}`} style={{ ...clip1, fontSize: '0.7rem' }}>
              {displaySymbol(primarySym)}
            </span>
            <span className="font-semibold leading-none tabular-nums" style={{ ...clip1, fontSize: `calc(min(11cqw, 30cqh) * ${lenScale})`, color: isDead ? inkMuted : 'var(--w-ink-1)' }}>
              {chart ? fmtPrice(chart.ltp) : '-'}
            </span>
            <span className="tabular-nums" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', fontWeight: 600, color: isDead ? inkMuted : color }}>
              <Arrow dir={stats?.dir} dead={isDead} size={8} />
              {isDead ? '-' : `${stats.change > 0 ? '+' : ''}${fmtPrice(stats.change)} (${pctText(stats)})`}
            </span>
          </div>
          <div style={{ flex: 1, minWidth: 0, height: '100%' }}>
            <Sparkline prices={chart?.prices ?? []} dir={stats?.dir ?? 'flat'} dead={isDead} height={40} fill />
          </div>
        </div>
      ),
    );
  }

  // ── 2x2 and 3x2: single-stock card, sparkline bleeding off the bottom ────────
  const wide = face === 'wide';
  return shell(
    <>
      <div className="flex items-center justify-between px-3 pt-3 pb-1 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`stk-header-symbol${isDead ? ' stk-header-symbol--dead' : ' stk-header-symbol--live'}`}>
            {displaySymbol(primarySym) || '-'}
          </span>
          {AgeOrRetry}
        </div>
        {HeaderActions}
      </div>

      <div className="shrink-0 px-3 pb-0">
        {isFirstLoad ? (
          <FaceSkeleton face={face} />
        ) : (
          <>
            <div className="flex items-baseline gap-2 mt-0.5" style={{ minWidth: 0 }}>
              <span
                className="font-semibold leading-none tabular-nums transition-colors duration-300"
                style={{ ...clip1, fontSize: `calc(min(17cqmin, 15cqw) * ${lenScale})`, color: isDead ? inkMuted : 'var(--w-ink-1)' }}
              >
                {chart ? fmtPrice(chart.ltp) : '-'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 mt-1" style={{ color: isDead ? inkMuted : color, transition: 'color 0.3s' }}>
              <Arrow dir={stats?.dir} dead={isDead} size={8} />
              <span className="text-xs font-semibold tabular-nums">
                {isDead ? '0.00' : `${stats.change > 0 ? '+' : ''}${fmtPrice(stats.change)}`}
              </span>
              <span className="text-[10px] font-medium tabular-nums" style={{ opacity: isDead ? 0.4 : 1 }}>
                ({isDead ? '0.00%' : pctText(stats)})
              </span>
            </div>

            <div className="grid grid-cols-3 items-baseline gap-x-2 mt-1.5">
              {[
                { label: 'O', val: chart?.open },
                { label: 'H', val: chart?.high },
                { label: 'L', val: chart?.low },
              ].map(({ label, val }) => (
                <div key={label} className="flex items-baseline gap-0.5" style={{ minWidth: 0 }}>
                  <span className="font-medium shrink-0" style={{ fontSize: ohlSize, color: inkMuted }}>{label}</span>
                  <span className="tabular-nums transition-colors duration-300" style={{ ...clip1, fontSize: ohlSize, color: isDead ? inkMuted : 'var(--w-ink-3)' }}>
                    {val != null ? fmtOHL(val) : '-'}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Elastic gap: fills available space when card is tall, collapses to 0 when short */}
      <div className="flex-1 min-h-0" />

      <div className="shrink-0" style={{ lineHeight: 0 }}>
        <Sparkline prices={chart?.prices ?? []} dir={stats?.dir ?? 'flat'} dead={isDead} height={wide ? 92 : 64} />
      </div>
    </>,
  );
};
