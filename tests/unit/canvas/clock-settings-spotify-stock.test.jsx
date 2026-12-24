/**
 * Tests for clock/Settings.jsx and spotify/Widget.jsx
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

global.ResizeObserver = class { observe() { } unobserve() { } disconnect() { } };

// Mock the icon registry
vi.mock('../../../app/icons', async (importOriginal) => ({
  ...(await importOriginal()),
  SkipStartFill: () => <span>Prev</span>,
  SkipEndFill: () => <span>Next</span>,
  PlayFill: () => <span>Play</span>,
  PauseFill: () => <span>Pause</span>,
  XLg: () => <span aria-hidden="true">✕</span>,
  MusicNoteBeamed: () => <span data-testid="music-icon">Music</span>,
  BalloonFill: () => <span>🎈</span>,
  PersonHeart: () => <span>🫶</span>,
  HeartFill: () => <span>♥</span>,
  StarFill: () => <span>⭐</span>,
  GeoAlt: () => <span>📍</span>,
  XCircleFill: () => <span>✕</span>,
  Search: () => <span>🔍</span>,
  GraphUpArrow: () => <span>📈</span>,
  InfoCircleFill: () => <span>ℹ</span>,
  Grid3x3GapFill: () => <span>▦</span>,
  CalendarCheck: () => <span>✅</span>,
  ListUl: () => <span>☰</span>,
  PlusLg: () => <span>+</span>,
  ArrowUpRight: () => <span aria-hidden="true">↗</span>,
}));

// Prevent store init crash (circular dep via widget registry)
vi.mock('../../../app/store/useWidgetInstancesStore', () => ({
  useWidgetInstancesStore: vi.fn((selector) =>
    typeof selector === 'function' ? selector({ instances: [], widgetSettings: {} }) : undefined
  ),
}));

// Mock BaseWidget to just render children
vi.mock('../../../app/widgets/BaseWidget', () => ({
  BaseWidget: React.forwardRef(({ children, className, settingsContent, onRemove }, ref) => (
    <div ref={ref} data-testid="base-widget" className={className}>
      {children}
      {settingsContent && <div data-testid="settings-slot">{typeof settingsContent === 'function' ? settingsContent(vi.fn()) : settingsContent}</div>}
    </div>
  )),
}));

// Mock useWidgetSettings hook
vi.mock('../../../app/widgets/useWidgetSettings', () => ({
  useWidgetSettings: vi.fn(),
}));

// Mock spotify utils (media/utils): kept for any transitive import
vi.mock('../../../app/widgets/media/utils', () => ({
  SPOTIFY_CLIENT_ID: null, // Default: not configured
  connectSpotify: vi.fn(),
  disconnectSpotify: vi.fn(),
  isSpotifyConnected: vi.fn(() => false),
  getCurrentPlayback: vi.fn(() => Promise.resolve(null)),
  setPlayPause: vi.fn(),
  skipNext: vi.fn(),
  skipPrev: vi.fn(),
  extractAlbumColor: vi.fn(() => Promise.resolve(null)),
  fetchAndCacheProfile: vi.fn(() => Promise.resolve(null)),
  getSpotifyProfile: vi.fn(() => Promise.resolve(null)),
  getChromeMedia: vi.fn(() => Promise.resolve([])),
}));

// Mock stock utils for Stock widget tests
vi.mock('../../../app/widgets/stock/utils', () => ({
  fetchChart: vi.fn(() => Promise.resolve(null)),
  fetchCompanies: vi.fn(() => Promise.resolve([])),
  buildSparklinePaths: vi.fn(() => ({ line: '', area: '' })),
  priceStats: vi.fn(() => ({ dir: 'flat', change: 0, pct: 0 })),
  fmtPrice: vi.fn(v => (v != null ? String(v) : '-')),
  fmtOHL: vi.fn(v => (v != null ? String(v) : '-')),
  fmtVolume: vi.fn(v => (v != null ? String(v) : '-')),
  fmtSignedAmount: vi.fn(v => (v != null ? String(v) : '-')),
  holdingPnl: vi.fn(() => ({ totalUnits: 0, avgCost: null, costBasis: 0, marketValue: 0, pnl: 0, pnlPct: 0 })),
  humanizeAge: vi.fn(() => 'just now'),
  displaySymbol: vi.fn(v => v),
  searchInternational: vi.fn(() => Promise.resolve([])),
  INTL_PREFIX: 'INTL:',
  isIntlSymbol: vi.fn(() => false),
  intlTicker: vi.fn(v => v),
}));

// The stock widget reads chart data from the shared useStocks hook (DataHub).
vi.mock('../../../app/widgets/stock/useStocks', () => ({
  useStocks: vi.fn(),
}));

import { Settings as ClockSettings } from '../../../app/widgets/clock/Settings';
import { Widget as StockWidget } from '../../../app/widgets/stock/Widget';

import { useWidgetSettings } from '../../../app/widgets/useWidgetSettings';
import { fetchChart } from '../../../app/widgets/stock/utils';
import { useStocks } from '../../../app/widgets/stock/useStocks';

// ─────────────────────────────────────────────────────────────────────────────
// Clock Settings
// ─────────────────────────────────────────────────────────────────────────────
describe('Clock Settings', () => {
  let onChange;

  beforeEach(() => {
    onChange = vi.fn();
  });

  it('renders the time format row, which can follow Settings', () => {
    render(<ClockSettings format="system" timezones={[]} onChange={onChange} />);
    expect(screen.getByText('Time format')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Follow Settings' }).getAttribute('aria-checked')).toBe('true');
  });

  it('renders 24-hour and 12-hour buttons', () => {
    render(<ClockSettings format="24h" timezones={[]} onChange={onChange} />);
    expect(screen.getByText('24-hour')).toBeTruthy();
    expect(screen.getByText('12-hour')).toBeTruthy();
  });

  it('calls onChange when 12-hour format is clicked', () => {
    render(<ClockSettings format="24h" timezones={[]} onChange={onChange} />);
    fireEvent.click(screen.getByText('12-hour'));
    expect(onChange).toHaveBeenCalledWith('format', '12h');
  });

  it('calls onChange when 24-hour format is clicked', () => {
    render(<ClockSettings format="12h" timezones={[]} onChange={onChange} />);
    fireEvent.click(screen.getByText('24-hour'));
    expect(onChange).toHaveBeenCalledWith('format', '24h');
  });

  it('renders More clocks section', () => {
    render(<ClockSettings format="24h" timezones={[]} onChange={onChange} />);
    expect(screen.getByText('More clocks')).toBeTruthy();
  });

  it('says how many clocks fit', () => {
    render(<ClockSettings format="24h" timezones={[]} onChange={onChange} />);
    expect(screen.getByText('Up to two cities under the time')).toBeTruthy();
  });

  it('shows a timezone search input when a slot is free', () => {
    render(<ClockSettings format="24h" timezones={[]} onChange={onChange} />);
    expect(screen.getByPlaceholderText('Search a city or country')).toBeTruthy();
  });

  it('calls onChange with timezones when timezone is selected', () => {
    render(<ClockSettings format="24h" timezones={[]} onChange={onChange} />);
    fireEvent.click(screen.getByText('New York'));
    expect(onChange).toHaveBeenCalledWith('timezones', ['America/New_York']);
  });

  it('shows existing timezone with its label when timezones has one value', () => {
    render(<ClockSettings format="24h" timezones={['America/New_York']} onChange={onChange} />);
    // Should show label (sans timezone offset in parens)
    expect(screen.getByText('New York')).toBeTruthy();
  });

  it('names the city, not the zone id', () => {
    render(<ClockSettings format="24h" timezones={['America/New_York']} onChange={onChange} />);
    expect(screen.queryByText('America/New_York')).toBeNull();
  });

  it('shows remove button for existing timezone', () => {
    render(<ClockSettings format="24h" timezones={['America/New_York']} onChange={onChange} />);
    expect(screen.getByLabelText('Remove New York')).toBeTruthy();
  });

  it('calls onChange to remove timezone when Remove is clicked', () => {
    render(<ClockSettings format="24h" timezones={['America/New_York']} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Remove New York'));
    expect(onChange).toHaveBeenCalledWith('timezones', []);
  });

  it('shows a search input for the second slot when slot 0 is filled', () => {
    render(<ClockSettings format="24h" timezones={['America/New_York']} onChange={onChange} />);
    expect(screen.getByPlaceholderText('Search a city or country')).toBeTruthy();
  });

  it('drops the search once both clocks are picked', () => {
    render(<ClockSettings format="24h" timezones={['America/New_York', 'Asia/Tokyo']} onChange={onChange} />);
    expect(screen.getByText('New York')).toBeTruthy();
    expect(screen.getByText('Tokyo')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Search a city or country')).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Media Widget (formerly Spotify): the Spotify player moved into the media
// widget (app/widgets/media/Widget.jsx), which is covered by other suites.
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// Stock Widget
// ─────────────────────────────────────────────────────────────────────────────
describe('Stock Widget', () => {
  const makeData = (ltp) => ({
    ltp, prevClose: ltp - 100, prices: [ltp - 100, ltp],
    open: ltp - 50, high: ltp, low: ltp - 80,
  });

  beforeEach(() => {
    vi.mocked(useWidgetSettings).mockReturnValue([{ symbols: ['GBIME'] }, vi.fn()]);
    vi.mocked(useStocks).mockReturnValue({ stocks: [], refresh: vi.fn(), updatedAt: null });
  });

  it('renders BaseWidget', async () => {
    render(<StockWidget id="stock-1" onRemove={vi.fn()} />);
    expect(await screen.findByTestId('base-widget')).toBeTruthy();
  });

  it('renders symbol label for single stock', async () => {
    vi.mocked(useStocks).mockReturnValue({
      stocks: [{ sym: 'GBIME', data: makeData(1500) }],
      refresh: vi.fn(),
      updatedAt: Date.now(),
    });
    render(<StockWidget id="stock-1" onRemove={vi.fn()} />);
    await screen.findByTestId('base-widget');
    expect(screen.getAllByText('GBIME').length).toBeGreaterThan(0);
  });

  it('renders skeleton when no chart data loaded', async () => {
    render(<StockWidget id="stock-1" onRemove={vi.fn()} />);
    // stocks empty → isFirstLoad → skeleton rendered (no price/symbol yet)
    expect(await screen.findByTestId('base-widget')).toBeTruthy();
  });

  it('renders Watchlist label for multi-stock view', async () => {
    vi.mocked(useWidgetSettings).mockReturnValue([{ symbols: ['GBIME', 'NABIL'] }, vi.fn()]);
    render(<StockWidget id="stock-1" onRemove={vi.fn()} />);
    await screen.findByTestId('base-widget');
    expect(screen.getByText('Watchlist')).toBeTruthy();
  });

  it('renders all symbols in list view', async () => {
    vi.mocked(useWidgetSettings).mockReturnValue([{ symbols: ['GBIME', 'NABIL', 'SCB'] }, vi.fn()]);
    vi.mocked(useStocks).mockReturnValue({
      stocks: [
        { sym: 'GBIME', data: makeData(1500) },
        { sym: 'NABIL', data: makeData(800) },
        { sym: 'SCB', data: makeData(300) },
      ],
      refresh: vi.fn(),
      updatedAt: Date.now(),
    });
    render(<StockWidget id="stock-1" onRemove={vi.fn()} />);
    await screen.findByTestId('base-widget');
    expect(screen.getAllByText('GBIME').length).toBeGreaterThan(0);
    expect(screen.getAllByText('NABIL').length).toBeGreaterThan(0);
    expect(screen.getAllByText('SCB').length).toBeGreaterThan(0);
  });

  it('renders stock refresh button', async () => {
    vi.mocked(useStocks).mockReturnValue({
      stocks: [{ sym: 'GBIME', data: makeData(1500) }],
      refresh: vi.fn(),
      updatedAt: Date.now(),
    });
    render(<StockWidget id="stock-1" onRemove={vi.fn()} />);
    await screen.findByTestId('base-widget');
    expect(screen.getByRole('button', { name: /refresh/i })).toBeTruthy();
  });

  it('renders with empty symbols array', async () => {
    vi.mocked(useWidgetSettings).mockReturnValue([{ symbols: [] }, vi.fn()]);
    render(<StockWidget id="stock-1" onRemove={vi.fn()} />);
    expect(await screen.findByTestId('base-widget')).toBeTruthy();
  });
});
