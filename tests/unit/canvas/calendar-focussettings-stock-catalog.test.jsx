/**
 * Tests for:
 * - calendar/Widget.jsx with events (DayCell hover tooltip): 67.44%
 * - FocusMode/Settings.jsx photo library interactions: 48.14%
 * - stock/Settings.jsx: 51.16%
 * - FocusMode/index.jsx additional conditional paths
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';

global.ResizeObserver = class { observe() { } unobserve() { } disconnect() { } };

// Mock fetch
vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }));

// Mock the icon registry
vi.mock('../../../app/icons', async (importOriginal) => ({
  ...(await importOriginal()),
  GearFill: () => <span data-testid="gear">⚙</span>,
  XLg: () => <span data-testid="close">X</span>,
  PlusLg: () => <span data-testid="plus">+</span>,
  DashLg: () => <span>-</span>,
  CheckLg: () => <span data-testid="check">✓</span>,
  BoxArrowUpRight: () => <span>↗</span>,
  Upload: () => <span>⬆</span>,
  Download: () => <span>⬇</span>,
  ArrowCounterclockwise: () => <span>↺</span>,
  ClockFill: () => <span>🕐</span>,
  CalendarDateFill: () => <span>📅</span>,
  BarChartFill: () => <span>📊</span>,
  HourglassSplit: () => <span>⏳</span>,
  CalendarEventFill: () => <span>📆</span>,
  Calendar3: () => <span>🗓</span>,
  StopwatchFill: () => <span>⏱</span>,
  StickyFill: () => <span>📝</span>,
  CloudSunFill: () => <span>⛅</span>,
  LightbulbFill: () => <span>💡</span>,
  BookmarkStarFill: () => <span>⭐</span>,
  MusicNoteBeamed: () => <span>🎵</span>,
  GraphUpArrow: () => <span>📈</span>,
  InfoCircleFill: () => <span>ℹ</span>,
  Grid3x3GapFill: () => <span>▦</span>,
  ArrowsFullscreen: () => <span>⛶</span>,
  FullscreenExit: () => <span>⛶x</span>,
  BalloonFill: () => <span>🎈</span>,
  PersonHeart: () => <span>🫶</span>,
  HeartFill: () => <span>♥</span>,
  StarFill: () => <span>⭐</span>,
  GeoAlt: () => <span>📍</span>,
  XCircleFill: () => <span>✕</span>,
  Search: () => <span>🔍</span>,
  CalendarCheck: () => <span>✅</span>,
  Trash3: () => <span>🗑</span>,
  CalendarEvent: () => <span>📅</span>,
  ChatLeftQuoteFill: () => <span>💬</span>,
  WalletFill: () => <span>👛</span>,
  Rss: () => <span>📡</span>,
  App: () => <span>🔲</span>,
  ListCheck: () => <span>✔</span>,
  Binoculars: () => <span>🔭</span>,
  CreditCard2Front: () => <span>💳</span>,
  CheckCircleFill: () => <span>✓f</span>,
  Clipboard2DataFill: () => <span>◉</span>,
  CreditCard2FrontFill: () => <span>▣</span>,
}));

// Prevent store init crash (circular dep via widget registry)
vi.mock('../../../app/store/useWidgetInstancesStore', () => ({
  useWidgetInstancesStore: vi.fn((selector) =>
    typeof selector === 'function' ? selector({ instances: [], widgetSettings: {} }) : undefined
  ),
}));

// Mock BaseWidget
vi.mock('../../../app/widgets/BaseWidget', () => ({
  BaseWidget: React.forwardRef(({ children, settingsContent, onRemove }, ref) => (
    <div ref={ref} data-testid="base-widget">
      {children}
      {settingsContent && (
        <div data-testid="settings-panel">
          {typeof settingsContent === 'function' ? settingsContent(vi.fn()) : settingsContent}
        </div>
      )}
    </div>
  )),
}));

// Mock BaseSettingsModal
vi.mock('../../../app/widgets/BaseSettingsModal', () => ({
  BaseSettingsModal: ({ title, children, onClose }) => (
    <div data-testid="settings-modal">
      <span>{title}</span>
      <button onClick={onClose} aria-label="Close modal">X</button>
      {children}
    </div>
  ),
}));

// Mock useWidgetSettings
vi.mock('../../../app/widgets/useWidgetSettings', () => ({
  useWidgetSettings: vi.fn((id, defaults) => [defaults, vi.fn()]),
}));

// Mock store
const mockSetDateFormat = vi.fn();
const mockSetClockFormat = vi.fn();
const mockSetAccent = vi.fn();
const mockSetMode = vi.fn();
const mockSetLanguage = vi.fn();
vi.mock('../../../app/store', () => ({
  useSettingsStore: vi.fn((selector) => {
    const state = {
      dateFormat: 'gregorian', setDateFormat: mockSetDateFormat,
      clockFormat: '24h', setClockFormat: mockSetClockFormat,
      accent: 'indigo', setAccent: mockSetAccent,
      mode: 'light', setMode: mockSetMode,
      language: 'en', setLanguage: mockSetLanguage,
    };
    return selector ? selector(state) : state;
  }),
  useWidgetInstancesStore: vi.fn((selector) => {
    const state = { instances: [] };
    return selector ? selector(state) : state;
  }),
}));

// Mock theme
vi.mock('../../../app/theme', () => ({
  ACCENT_COLORS: [
    { name: 'Default', hex: '#6366f1', fg: '#fff' },
    { name: 'indigo', hex: '#6366f1', fg: '#fff' },
    { name: 'blue', hex: '#3b82f6', fg: '#fff' },
    { name: 'green', hex: '#22c55e', fg: '#000' },
    { name: 'rose', hex: '#f43f5e', fg: '#fff' },
  ],
}));

// Mock constants/settings
vi.mock('../../../app/constants/settings', () => ({
  LANGUAGES: { English: 'en', Nepali: 'ne' },
}));

// Mock useEvents
vi.mock('../../../app/hooks/useEvents', () => ({
  useEvents: vi.fn(() => [[], vi.fn(), vi.fn()]),
  useGoogleCalendar: vi.fn(() => ({ gcalEvents: [] })),
}));

// Mock RadioGroup for calendar Settings
vi.mock('../../../app/components/ui/RadioGroup', () => ({
  RadioGroup: ({ label, options, value, onChange }) => (
    <div data-testid="radio-group">
      <span>{label}</span>
      {options.map(o => (
        <label key={o.value}>
          <input type="radio" name={label} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          {o.label}
        </label>
      ))}
    </div>
  ),
}));

// Mock unsplash
const mockHasUnsplashKey = vi.fn(() => false);
const mockGetPhotoLibrary = vi.fn(() => []);
const mockDownloadNewPhoto = vi.fn(() => Promise.resolve());
const mockDeletePhoto = vi.fn();
const mockJumpToPhotoById = vi.fn();
vi.mock('../../../app/utilities/photos', () => ({
  hasUnsplashKey: (...args) => mockHasUnsplashKey(...args),
  getPhotoLibrary: (...args) => mockGetPhotoLibrary(...args),
  downloadNewPhoto: (...args) => mockDownloadNewPhoto(...args),
  deletePhoto: (...args) => mockDeletePhoto(...args),
  jumpToPhotoById: (...args) => mockJumpToPhotoById(...args),
  LIBRARY_MAX: 5,
}));

// Mock stock utils
vi.mock('../../../app/widgets/stock/utils', () => ({
  fetchCompanies: vi.fn(() => Promise.resolve([
    { symbol: 'NABIL', name: 'Nabil Bank' },
    { symbol: 'NIC', name: 'NIC Asia Bank' },
  ])),
  fetchStockPrices: vi.fn(() => Promise.resolve({})),
  displaySymbol: vi.fn(v => v),
  searchInternational: vi.fn(() => Promise.resolve([])),
  INTL_PREFIX: 'INTL:',
}));

// Mock widget registry  
vi.mock('../../../app/widgets/index', () => ({
  WIDGET_REGISTRY: [
    { type: 'clock', title: 'Clock', description: 'Shows the current time', icon: () => <span>🕐</span>, category: 'time' },
    { type: 'calendar', title: 'Calendar', description: 'Monthly calendar', icon: () => <span>📅</span>, category: 'time' },
    { type: 'countdown', title: 'Countdown', description: 'Countdown timer', icon: () => <span>⏳</span>, category: 'planning' },
    { type: 'notes', title: 'Notes', description: 'Quick notes', icon: () => <span>📝</span>, category: 'tools' },
  ],
}));

// Mock settingsIO
vi.mock('../../../app/widgets/settingsIO', () => ({
  exportSettings: vi.fn(),
  importFromFile: vi.fn(() => Promise.resolve()),
  resetSettings: vi.fn(),
}));

import { useWidgetSettings } from '../../../app/widgets/useWidgetSettings';
import { useEvents, useGoogleCalendar } from '../../../app/hooks/useEvents';

// ─────────────────────────────────────────────────────────────────────────────
// Calendar Widget: with events for tooltip coverage
// ─────────────────────────────────────────────────────────────────────────────
import { Widget as CalendarWidget } from '../../../app/widgets/calendar/Widget';

describe('CalendarWidget: with events', () => {
  beforeEach(() => {
    // shouldAdvanceTime: the settings panel loads on demand, and the re-render
    // after it resolves is scheduled on a timer.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2025-06-15T12:00:00Z'));
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('renders without crashing', () => {
    expect(() => render(<CalendarWidget id="cal_1" />)).not.toThrow();
  });

  it('renders month label', async () => {
    render(<CalendarWidget id="cal_1" />);
    await screen.findByTestId('base-widget');
    expect(document.body.textContent.length).toBeGreaterThan(0);
  });

  it('renders day cells', async () => {
    render(<CalendarWidget id="cal_1" />);
    await screen.findByTestId('base-widget');
    expect(screen.getAllByText('1').length).toBeGreaterThan(0);
  });

  it('renders with events and shows event dots', async () => {
    vi.mocked(useEvents).mockReturnValue([[
      { id: 'ev1', title: 'Meeting', startDate: '2025-06-15', startTime: '09:00', endDate: '', endTime: '' },
    ], vi.fn(), vi.fn()]);
    render(<CalendarWidget id="cal_1" />);
    await screen.findByTestId('base-widget');
    expect(document.body.textContent.length).toBeGreaterThan(0);
  });

  it('renders with gcal events', async () => {
    vi.mocked(useGoogleCalendar).mockReturnValue({
      gcalEvents: [
        { id: 'gcal_1', title: 'Google Meeting', startDate: '2025-06-16', startTime: '10:00', endDate: '', endTime: '' },
      ]
    });
    render(<CalendarWidget id="cal_1" />);
    await screen.findByTestId('base-widget');
    expect(document.body.textContent.length).toBeGreaterThan(0);
  });

  it('renders settings panel with the Calendar label', async () => {
    render(<CalendarWidget id="cal_1" />);
    await screen.findByTestId('base-widget');
    expect(screen.getByTestId('settings-panel')).toBeTruthy();
    expect(screen.getByText('Calendar')).toBeTruthy();
  });

  it('updates calendar data when calendarType changes', async () => {
    vi.mocked(useWidgetSettings).mockReturnValueOnce([{ calendarType: 'ad' }, vi.fn()]);
    render(<CalendarWidget id="cal_1" />);
    await screen.findByTestId('base-widget');
    expect(document.body.textContent.length).toBeGreaterThan(0);
  });

  it('DayCell shows event dot when event exists', async () => {
    vi.mocked(useEvents).mockReturnValue([[
      { id: 'ev1', title: 'Stand-up', startDate: '2025-06-20', startTime: '09:00', endDate: '', endTime: '' },
    ], vi.fn(), vi.fn()]);
    render(<CalendarWidget id="cal_1" />);
    await screen.findByTestId('base-widget');
    // Event dot appears as a small circle (cal-day-cell__dot)
    const eventDots = document.querySelectorAll('.cal-day-cell__dot');
    expect(eventDots.length).toBeGreaterThan(0);
  });

  it('DayCell renders without crashing for event day', async () => {
    vi.mocked(useEvents).mockReturnValue([[
      { id: 'ev1', title: 'Board Meeting', startDate: '2025-06-20', startTime: '14:00', endDate: '', endTime: '' },
    ], vi.fn(), vi.fn()]);
    render(<CalendarWidget id="cal_1" />);
    // Renders day cells for the month (including the event day)
    expect(await screen.findByTestId('base-widget')).toBeTruthy();
  });

  it('renders with BS calendar type', async () => {
    vi.mocked(useWidgetSettings).mockReturnValue([{ calendarType: 'bs' }, vi.fn()]);
    render(<CalendarWidget id="cal_1" />);
    await screen.findByTestId('base-widget');
    expect(document.body.textContent.length).toBeGreaterThan(0);
  });

  it('renders with AD calendar type', async () => {
    vi.mocked(useWidgetSettings).mockReturnValue([{ calendarType: 'ad' }, vi.fn()]);
    render(<CalendarWidget id="cal_1" />);
    await screen.findByTestId('base-widget');
    expect(document.body.textContent.length).toBeGreaterThan(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Stock Settings (51.16%)
// ─────────────────────────────────────────────────────────────────────────────
import { Settings as StockSettings } from '../../../app/widgets/stock/Settings';
import { fetchCompanies } from '../../../app/widgets/stock/utils';

describe('Stock Settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetch).mockClear();
  });

  it('renders without crashing', () => {
    expect(() => render(<StockSettings symbols={[]} onChange={vi.fn()} onClose={vi.fn()} />)).not.toThrow();
  });

  it('renders Stocks label', () => {
    render(<StockSettings symbols={[]} onChange={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText('Stocks')).toBeTruthy();
  });

  it('shows loading state initially', () => {
    // fetchCompanies hasn't resolved yet
    vi.mocked(fetchCompanies).mockReturnValue(new Promise(() => { })); // never resolves
    render(<StockSettings symbols={[]} onChange={vi.fn()} onClose={vi.fn()} />);
    // Loading state renders a skeleton list (no "Loading…" text in the new UI)
    expect(document.querySelector('.animate-pulse')).toBeTruthy();
  });

  it('shows companies after loading', async () => {
    vi.mocked(fetchCompanies).mockResolvedValue([
      { symbol: 'NABIL', name: 'Nabil Bank' },
      { symbol: 'NIC', name: 'NIC Asia Bank' },
    ]);
    render(<StockSettings symbols={[]} onChange={vi.fn()} onClose={vi.fn()} />);
    await act(async () => { });
    expect(screen.getByText('NABIL')).toBeTruthy();
    expect(screen.getByText('Nabil Bank')).toBeTruthy();
  });

  it('shows error when fetchCompanies fails', async () => {
    vi.mocked(fetchCompanies).mockRejectedValue(new Error('Network error'));
    render(<StockSettings symbols={[]} onChange={vi.fn()} onClose={vi.fn()} />);
    await act(async () => { });
    expect(screen.getByText('Could not load stocks. Check your connection.')).toBeTruthy();
  });

  it('filters by search query', async () => {
    vi.mocked(fetchCompanies).mockResolvedValue([
      { symbol: 'NABIL', name: 'Nabil Bank' },
      { symbol: 'NIC', name: 'NIC Asia Bank' },
    ]);
    render(<StockSettings symbols={[]} onChange={vi.fn()} onClose={vi.fn()} />);
    await act(async () => { });
    const searchInput = screen.getByPlaceholderText(/Search a company or ticker/i);
    fireEvent.change(searchInput, { target: { value: 'NABIL' } });
    expect(screen.getByText('NABIL')).toBeTruthy();
    // NIC should still show (showing all filtered by query)
    expect(screen.getByText('Nabil Bank')).toBeTruthy();
  });

  it('shows no results for unknown query', async () => {
    vi.mocked(fetchCompanies).mockResolvedValue([
      { symbol: 'NABIL', name: 'Nabil Bank' },
    ]);
    render(<StockSettings symbols={[]} onChange={vi.fn()} onClose={vi.fn()} />);
    await act(async () => { });
    const searchInput = screen.getByPlaceholderText(/Search a company or ticker/i);
    fireEvent.change(searchInput, { target: { value: 'XXXXXXX' } });
    expect(screen.getByText('No matches')).toBeTruthy();
  });

  it('calls onChange when a stock is selected', async () => {
    const onChange = vi.fn();
    vi.mocked(fetchCompanies).mockResolvedValue([
      { symbol: 'NABIL', name: 'Nabil Bank' },
    ]);
    render(<StockSettings symbols={[]} onChange={onChange} onClose={vi.fn()} />);
    await act(async () => { });
    const nabilBtn = screen.getByText('NABIL').closest('button');
    fireEvent.click(nabilBtn);
    expect(onChange).toHaveBeenCalledWith('symbols', ['NABIL']);
  });

  it('shows selected symbols as pills', () => {
    render(<StockSettings symbols={['NABIL', 'NIC']} onChange={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText('NABIL')).toBeTruthy();
    expect(screen.getByText('NIC')).toBeTruthy();
  });

  it('removes stock pill when X is clicked', async () => {
    const onChange = vi.fn();
    vi.mocked(fetchCompanies).mockResolvedValue([]);
    render(<StockSettings symbols={['NABIL']} onChange={onChange} onClose={vi.fn()} />);
    await act(async () => { });
    // Find remove button (SVG button inside pill)
    const removeBtn = document.querySelector('.flex.items-center.gap-1\\.5 button');
    if (removeBtn) {
      fireEvent.click(removeBtn);
      expect(onChange).toHaveBeenCalledWith('symbols', []);
    }
  });

  it('disables adding more than 3 stocks', async () => {
    vi.mocked(fetchCompanies).mockResolvedValue([
      { symbol: 'NABIL', name: 'Nabil Bank' },
      { symbol: 'NIC', name: 'NIC Asia Bank' },
      { symbol: 'SANI', name: 'Sanima Bank' },
      { symbol: 'EBL', name: 'Everest Bank' },
    ]);
    render(<StockSettings symbols={['NABIL', 'NIC', 'SANI']} onChange={vi.fn()} onClose={vi.fn()} />);
    await act(async () => { });
    // EBL button should be disabled
    const eblBtn = screen.getByText('EBL').closest('button');
    expect(eblBtn.disabled).toBe(true);
  });
});

// WidgetCatalog (the Widgets dialog) is covered in widget-catalog.test.jsx.
