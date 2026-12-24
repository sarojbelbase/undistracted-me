import { useState, useEffect, useRef, useMemo, useId, Suspense } from 'react';
import { BaseWidget } from '../BaseWidget';
import { lazyPanel } from '../lazyPanel';
import { buildSparklinePaths, priceStats, fmtPrice, fmtSignedAmount, fmtOHL, displaySymbol, holdingPnl } from './utils';
import config from './config';
import { STOCK_COPY } from './copy';
import { usePrices } from './usePrices';
import { useStockBook } from './useStockBook';
import { useStocks } from './useStocks';
import { useOnline } from '../../hooks/useOnline';
import { useAgeLabel } from '../../hooks/useAgeLabel';
import { TooltipBtn } from '../../components/ui/TooltipBtn';
import { ExpandButton } from '../../components/ui/ExpandButton';
import { GlanceTile } from '../../components/ui/GlanceTile';
import { useWidgetSize } from '../WidgetSizeContext';
import { EmptyState } from '../../components/ui/EmptyState';
import { NoInternet, OfflineMark } from '../../components/ui/NoInternet';
import { IconButton } from '../../components/ui/IconButton';
import { GraphUpArrow, PlusLg } from '../../icons';
import { Button } from '../../components/ui/Button';

const ExpandedPanel = lazyPanel(() => import('./Expanded/ExpandedView'), 'ExpandedView');
const ExpandedView = ExpandedPanel.Component;

const SettingsPanel = lazyPanel(() => import('./Settings'), 'Settings');
const Settings = SettingsPanel.Component;

const AddPanel = lazyPanel(() => import('./StockDialog'), 'StockDialog');
const StockDialog = AddPanel.Component;

const copy = STOCK_COPY.card;

// ── Skeleton bone ──────────────────────────────────────────────────────────────
const Bone = ({ width, height = '0.9rem', className = '' }) => (
  <div
    className={`stk-bone ${className}`}
    style={{ width, height }}
  />
);

const StockSingleSkeleton = () => (
  <div className="flex flex-col gap-2 px-3 pt-1 pb-2">
    <Bone width="5rem" height="1.7rem" />
    <Bone width="3.5rem" height="0.75rem" />
    <div className="flex gap-3 mt-1">
      <Bone width="2rem" height="0.65rem" />
      <Bone width="2rem" height="0.65rem" />
      <Bone width="2rem" height="0.65rem" />
    </div>
  </div>
);

const StockListSkeleton = ({ count }) => (
  <div className="flex flex-col flex-1">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className={`flex items-center justify-between px-3 py-2 animate-pulse${i < count - 1 ? ' stk-row--divider' : ''}`}
      >
        <div className="flex flex-col gap-1">
          <Bone width="3rem" height="0.65rem" />
          <Bone width="2.5rem" height="0.8rem" />
        </div>
        <Bone width="2.5rem" height="0.65rem" />
      </div>
    ))}
  </div>
);

const DIR_COLOR = {
  up: 'var(--w-success)',
  down: 'var(--w-danger)',
  flat: 'var(--w-ink-4)',
};

// Sparkline: bleeds edge-to-edge at the bottom of the card.
// When `dead` is true it renders a flat baseline along the bottom edge.
const Sparkline = ({ prices, dir, dead = false }) => {
  const svgRef = useRef(null);
  const [vw, setVw] = useState(200);
  const VH = 56;
  const color = dead ? 'var(--w-ink-5)' : DIR_COLOR[dir];

  useEffect(() => {
    if (!svgRef.current) return;
    const obs = new ResizeObserver(([entry]) => {
      setVw(entry.contentRect.width || 200);
    });
    obs.observe(svgRef.current);
    return () => obs.disconnect();
  }, []);

  // When dead: flat line sitting at the bottom, area is just a sliver
  const baseY = VH - 1;
  const deadLine = `M0,${baseY} L${vw},${baseY}`;
  const deadArea = `${deadLine} L${vw},${VH} L0,${VH} Z`;

  // buildSparklinePaths (LTTB downsampling + Catmull-Rom) is the only non-trivial
  // work here; memoize so the ~30 s age-label tick doesn't rebuild the path.
  // deadLine/deadArea are string primitives (compared by value), so they are
  // stable deps across renders for the same vw.
  const { line, area } = useMemo(
    () => (dead ? { line: deadLine, area: deadArea } : buildSparklinePaths(prices, vw, VH)),
    [dead, deadLine, deadArea, prices, vw],
  );
  // Unique gradient id per widget instance: two duplicated stock widgets on the
  // same dashboard otherwise collide on document-global ids like "sg-up", and
  // fill="url(#sg-up)" would resolve to the first instance's gradient.
  const gradId = `sg-${useId().replace(/:/g, '')}-${dead ? 'dead' : dir}`;

  return (
    <svg
      ref={svgRef}
      width="100%"
      height={VH}
      viewBox={`0 0 ${vw} ${VH}`}
      preserveAspectRatio="none"
      overflow="visible"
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
        />
      )}
    </svg>
  );
};

// Compact row used in list view (2–3 symbols): 2-line layout so symbol never truncates
const StockRow = ({ sym, data, lots, isLast, grow = false }) => {
  const inkMuted = 'var(--w-ink-5)';
  const isDead = !data;
  const stats = data ? priceStats(data) : null;
  const color = stats ? DIR_COLOR[stats.dir] : inkMuted;

  // The gain of what is owned, on the tall card and only next to a real price.
  const pnl = holdingPnl(lots, data?.ltp);
  const hasHoldings = pnl.totalUnits > 0 && data;
  const pnlColor = hasHoldings
    ? pnl.pnl > 0 ? 'var(--w-success)' : pnl.pnl < 0 ? 'var(--w-danger)' : 'var(--w-ink-4)'
    : inkMuted;

  return (
    <div
      className={`stk-row${isLast ? '' : ' stk-row--divider'}`}
      style={grow ? { flex: 1 } : undefined}
    >
      {/* Left: symbol on top, price below */}
      <div className="stk-row__left">
        <span className={`stk-row__symbol${isDead ? ' stk-row__symbol--dead' : ' stk-row__symbol--live'}`}>
          {displaySymbol(sym)}
        </span>
        <span className={`stk-row__price${isDead ? ' stk-row__price--dead' : ' stk-row__price--live'}`}>
          {data ? fmtPrice(data.ltp) : '-'}
        </span>
        {hasHoldings && (
          <span className="stk-row__holding" style={{ color: pnlColor }}>
            {copy.mine(fmtSignedAmount(pnl.pnl))}
          </span>
        )}
      </div>

      {/* Right: direction arrow + percentage */}
      <div
        className="stk-row__right"
        style={{ color: isDead ? inkMuted : color }}
      >
        <svg width="7" height="7" viewBox="0 0 8 8" fill="currentColor" className={isDead ? 'stk-row__arrow-icon--dead' : 'stk-row__arrow-icon'}>
          {!isDead && stats?.dir === 'up'
            ? <polygon points="4,0 8,8 0,8" />
            : !isDead && stats?.dir === 'down'
              ? <polygon points="0,0 8,0 4,8" />
              : <rect x="0" y="3" width="8" height="2" rx="1" />
          }
        </svg>
        <span className="stk-row__pct">
          {isDead ? '-' : `${stats?.pct > 0 ? '+' : ''}${stats?.pct.toFixed(2)}%`}
        </span>
      </div>
    </div>
  );
};

export const Widget = ({ id, onRemove }) => {
  const { cols, rows } = useWidgetSize();
  const isTile = cols === 1 && rows === 1;
  const isTall = rows >= 3;
  const book = useStockBook(id);
  const { symbols, holdings } = book;
  // The card may be empty while there are still holdings to look at.
  const ownsAny = Object.keys(holdings).length > 0;
  const [expanded, setExpanded] = useState(false);
  const [adding, setAdding] = useState(false);
  const online = useOnline();

  // Shared with Focus Mode, so the prices are too.
  const card = useStocks();
  const { charts, at: refreshedAt, refresh: refreshMore } = usePrices(symbols, card);
  const refresh = () => {
    card.refresh();
    refreshMore();
  };

  // `at` says when the prices were fetched, not when this card first drew them.
  const loading = online && symbols.some((s) => charts[s] === undefined);
  const hasData = refreshedAt != null;
  const ageLabel = useAgeLabel(refreshedAt);

  // Nothing loaded: Retry stands where the age would, never next to it.
  const showRetry = symbols.length > 0 && !loading && !hasData;
  const noInternet = !online && symbols.length > 0 && !hasData;

  const cardRef = useRef(null);
  const [cardWidth, setCardWidth] = useState(200);

  useEffect(() => {
    if (!cardRef.current) return;
    const obs = new ResizeObserver(([entry]) => setCardWidth(entry.contentRect.width || 200));
    obs.observe(cardRef.current);
    return () => obs.disconnect();
  }, []);

  const isFirstLoad = loading && !hasData;
  const isSingle = symbols.length <= 1;
  const primarySym = symbols[0];
  const chart = isSingle ? (charts[primarySym] ?? null) : null;
  const stats = chart ? priceStats(chart) : null;
  const isDead = !primarySym || (isSingle && !chart);
  const color = stats ? DIR_COLOR[stats.dir] : 'var(--w-ink-3)';
  const narrow = cardWidth < 155;
  const inkMuted = 'var(--w-ink-5)';

  // Scale price font down for large numbers so they never clip
  const digits = chart ? Math.floor(chart.ltp).toString().length : 3;
  const priceSize = digits >= 6 ? '1.05rem'
    : digits >= 5 ? '1.2rem'
      : narrow ? '1.35rem'
        : 'clamp(1.35rem, 3.5vw, 1.85rem)';

  const ohlSize = '0.65rem';

  const settingsContent = <Settings book={book} />;

  // Portal-backed, so they render the same from every face.
  const panels = (
    <>
      {expanded && (
        <Suspense fallback={null}>
          <ExpandedView
            book={book}
            card={card}
            onClose={() => setExpanded(false)}
            settings={{ content: settingsContent, title: STOCK_COPY.settings.title }}
          />
        </Suspense>
      )}
      {adding && (
        <Suspense fallback={null}>
          <StockDialog book={book} onClose={() => setAdding(false)} />
        </Suspense>
      )}
    </>
  );

  // Left cluster: symbol (or Watchlist label) plus the age label, or Retry
  // where the age label sits when the last fetch failed. Never both.
  const AgeOrRetry = !online && hasData ? (
    <OfflineMark at={refreshedAt} />
  ) : noInternet ? null : showRetry ? (
    <Button variant="bare"
      type="button"
      className="stk-retry-label"
      onClick={refresh}
      aria-label={copy.retryAria}
    >
      {copy.retry}
    </Button>
  ) : (
    ageLabel && <span className="stk-age-label">{ageLabel}</span>
  );

  // Right cluster: refresh first, expand rightmost (matches every other
  // widget). Refresh stays always visible: it is a data action, not clutter.
  const HeaderActions = (
    <div className="flex items-center gap-1.5">
      {/* Tight header: negative margins keep the 28px hit area from growing the row */}
      <ExpandButton label={copy.open} onClick={() => setExpanded(true)} preload={ExpandedPanel.preload} className="-my-1.5" />
      <IconButton
        label={copy.add}
        size="sm"
        className="um-expand-btn -my-1.5 -mx-1.5"
        onClick={() => setAdding(true)}
        onPointerEnter={AddPanel.preload}
        onFocus={AddPanel.preload}
      >
        <PlusLg size={13} />
      </IconButton>
      <TooltipBtn
        tooltip={showRetry ? copy.retry : ageLabel ? copy.refreshAged(ageLabel) : copy.refresh}
        onClick={refresh}
        disabled={loading || !online}
        aria-label={showRetry ? copy.retry : ageLabel ? copy.refreshAged(ageLabel) : copy.refresh}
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

  // ── 1x1 glance tile: first symbol's price and change ─────────────────────────
  if (isTile) {
    let tile;
    if (!primarySym) {
      tile = (
        <GlanceTile
          icon={<GraphUpArrow size={18} />}
          value=""
          label={ownsAny ? STOCK_COPY.page.title : copy.tile}
          onClick={() => (ownsAny ? setExpanded : setAdding)(true)}
          onPreload={(ownsAny ? ExpandedPanel : AddPanel).preload}
          ariaLabel={ownsAny ? copy.open : copy.add}
        />
      );
    } else if (noInternet) {
      tile = <NoInternet compact size="sm" fill />;
    } else if (isFirstLoad) {
      tile = <GlanceTile value="-" label={displaySymbol(primarySym)} />;
    } else if (showRetry) {
      tile = <GlanceTile value="-" label={displaySymbol(primarySym)} sub={copy.tapRetry} onClick={refresh} ariaLabel={copy.retryAria} />;
    } else {
      const tileChart = charts[primarySym] ?? null;
      const tileStats = tileChart ? priceStats(tileChart) : null;
      const tileDir = tileStats?.dir ?? 'flat';
      const arrow = tileDir === 'up' ? '\u25B2' : tileDir === 'down' ? '\u25BC' : '';
      tile = (
        <GlanceTile
          value={tileChart ? fmtPrice(tileChart.ltp) : '-'}
          label={displaySymbol(primarySym)}
          sub={tileStats && `${arrow ? arrow + ' ' : ''}${tileStats.pct > 0 ? '+' : ''}${tileStats.pct.toFixed(2)}%`}
          subColor={DIR_COLOR[tileDir]}
          onClick={() => setExpanded(true)}
          onPreload={ExpandedPanel.preload}
          ariaLabel={copy.open}
        />
      );
    }
    return (
      <BaseWidget
        preload={SettingsPanel.preload}
        className="p-0 flex flex-col overflow-hidden"
        settingsContent={settingsContent}
        settingsTitle={config.title}
        onRemove={onRemove}
      >
        {tile}
        {panels}
      </BaseWidget>
    );
  }

  // ── No symbols yet: one calm prompt instead of a grid of dashes ───────────────
  if (symbols.length === 0) {
    return (
      <BaseWidget
        preload={SettingsPanel.preload}
        className="flex flex-col overflow-hidden"
        settingsContent={settingsContent}
        settingsTitle={config.title}
        onRemove={onRemove}
      >
        <div className="flex items-center justify-between px-3 pt-2 pb-1 shrink-0">
          <span className="stk-list-header-label">{copy.title}</span>
          <div className="flex items-center">
            {ownsAny ? <ExpandButton label={copy.open} onClick={() => setExpanded(true)} preload={ExpandedPanel.preload} /> : null}
            <IconButton label={copy.add} size="sm" accent onClick={() => setAdding(true)} onPointerEnter={AddPanel.preload} onFocus={AddPanel.preload}><PlusLg size={14} /></IconButton>
          </div>
        </div>
        <EmptyState
          fill
          size="sm"
          icon={<GraphUpArrow size={18} />}
          title={copy.empty.title}
          text={copy.empty.text}
        />
        {panels}
      </BaseWidget>
    );
  }

  // ── List view (2–3 symbols) ──────────────────────────────────────────────────
  if (!isSingle) {
    return (
      <BaseWidget
        preload={SettingsPanel.preload}
        ref={cardRef}
        className="flex flex-col overflow-hidden"
        settingsContent={settingsContent}
        settingsTitle={config.title}
        onRemove={onRemove}
      >
        <div className="flex items-center justify-between px-3 pt-2 pb-1 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="stk-list-header-label">{copy.list}</span>
            {AgeOrRetry}
          </div>
          {HeaderActions}
        </div>
        <div className="flex flex-col flex-1">
          {noInternet ? (
            <NoInternet size="sm" fill />
          ) : isFirstLoad ? (
            <StockListSkeleton count={symbols.length} />
          ) : symbols.map((sym, i) => (
            <StockRow
              key={sym}
              sym={sym}
              data={charts[sym]}
              lots={isTall ? holdings[sym]?.lots : undefined}
              isLast={i === symbols.length - 1}
              grow={isTall}
            />
          ))}
        </div>
        {panels}
      </BaseWidget>
    );
  }

  if (noInternet) {
    return (
      <BaseWidget
        preload={SettingsPanel.preload}
        ref={cardRef}
        className="flex flex-col overflow-hidden"
        settingsContent={settingsContent}
        settingsTitle={config.title}
        onRemove={onRemove}
      >
        <div className="flex items-center justify-between px-3 pt-3 pb-1 shrink-0">
          <span className="stk-header-symbol stk-header-symbol--live">{displaySymbol(primarySym)}</span>
        </div>
        <NoInternet size="sm" fill />
        {panels}
      </BaseWidget>
    );
  }

  // ── Single-stock view (sparkline graph) ──────────────────────────────────────
  return (
    <BaseWidget
      preload={SettingsPanel.preload}
      ref={cardRef}
      className="flex flex-col overflow-hidden"
      settingsContent={settingsContent}
      settingsTitle={config.title}
      onRemove={onRemove}
    >
      {/* ── Top bar ── */}
      <div className="flex items-center justify-between px-3 pt-3 pb-1 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`stk-header-symbol${isDead ? ' stk-header-symbol--dead' : ' stk-header-symbol--live'}`}
          >
            {displaySymbol(primarySym) || '-'}
          </span>
          {AgeOrRetry}
        </div>
        {HeaderActions}
      </div>

      {/* ── Body: natural height, never flex-stretched ── */}
      <div className="shrink-0 px-3 pb-0">
        {isFirstLoad ? (
          <StockSingleSkeleton />
        ) : (
          <>
            {/* Price */}
            <div className="flex items-baseline gap-2 mt-0.5">
              <span
                className="font-semibold leading-none tabular-nums transition-colors duration-300"
                style={{
                  fontSize: priceSize,
                  color: isDead ? inkMuted : 'var(--w-ink-1)',
                }}
              >
                {chart ? fmtPrice(chart.ltp) : '-'}
              </span>
            </div>

            {/* Change row */}
            <div className="flex items-center gap-1.5 mt-1" style={{ color: isDead ? inkMuted : color, transition: 'color 0.3s' }}>
              <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor" style={{ opacity: isDead ? 0.3 : 1 }}>
                {!isDead && stats?.dir === 'up'
                  ? <polygon points="4,0 8,8 0,8" />
                  : !isDead && stats?.dir === 'down'
                    ? <polygon points="0,0 8,0 4,8" />
                    : <rect x="0" y="3" width="8" height="2" rx="1" />
                }
              </svg>
              <span className="text-xs font-semibold tabular-nums">
                {isDead ? '0.00' : `${stats?.change > 0 ? '+' : ''}${fmtPrice(stats?.change)}`}
              </span>
              <span className="text-[10px] font-medium tabular-nums" style={{ opacity: isDead ? 0.4 : 1 }}>
                ({isDead ? '0.00%' : `${stats?.pct > 0 ? '+' : ''}${stats?.pct.toFixed(2)}%`})
              </span>
            </div>

            {/* O / H / L: always visible in single-stock view */}
            <div className="grid grid-cols-3 items-baseline gap-x-2 mt-1.5">
              {[
                { label: 'O', val: chart?.open },
                { label: 'H', val: chart?.high },
                { label: 'L', val: chart?.low },
              ].map(({ label, val }) => (
                <div key={label} className="flex items-baseline gap-0.5">
                  <span className="font-medium shrink-0" style={{ fontSize: ohlSize, color: inkMuted }}>{label}</span>
                  <span className="tabular-nums shrink-0 transition-colors duration-300" style={{ fontSize: ohlSize, color: isDead ? inkMuted : 'var(--w-ink-3)' }}>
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

      {/* ── Sparkline: always rendered at full height, never clipped ── */}
      <div className="shrink-0" style={{ lineHeight: 0 }}>
        <Sparkline prices={chart?.prices ?? []} dir={stats?.dir ?? 'flat'} dead={isDead} />
      </div>
      {panels}
    </BaseWidget>
  );
};

