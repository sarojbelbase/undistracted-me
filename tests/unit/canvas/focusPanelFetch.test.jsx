/** A switched-off Focus panel does not load its data. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { LeftZone } from '../../../app/components/FocusMode/zones/LeftZone';
import { useSettingsStore } from '../../../app/store/useSettingsStore';

const spies = vi.hoisted(() => ({
  events: vi.fn(() => [[]]),
  calendar: vi.fn(() => ({ gcalEvents: [] })),
  stocks: vi.fn(() => ({ stocks: [] })),
  occasions: vi.fn(() => []),
}));

vi.mock('../../../app/hooks/useEvents', () => ({
  useEvents: spies.events,
  useGoogleCalendar: spies.calendar,
}));
vi.mock('../../../app/widgets/occasions/useOccasions', () => ({ useOccasions: spies.occasions }));
vi.mock('../../../app/components/FocusMode/hooks', () => ({
  useFocusStocks: spies.stocks,
  useFocusSpotify: () => ({ spotify: null, progress: 0 }),
  useChromeMedia: () => ({ track: null }),
}));

const all = (on) => ({ pomodoro: on, event: on, occasion: on, stock: on, spotify: on });

beforeEach(() => {
  Object.values(spies).forEach((spy) => spy.mockClear?.());
});

const setPanels = (panels) => useSettingsStore.setState({ focusPanels: panels });

describe('Focus Mode left panels', () => {
  it('loads nothing for panels that are off', () => {
    setPanels(all(false));
    render(<LeftZone />);
    for (const hook of [spies.events, spies.calendar, spies.stocks, spies.occasions]) {
      expect(hook).not.toHaveBeenCalled();
    }
  });

  it('loads the data of the panels that are on', () => {
    setPanels(all(true));
    render(<LeftZone />);
    for (const hook of [spies.events, spies.calendar, spies.stocks, spies.occasions]) {
      expect(hook).toHaveBeenCalled();
    }
  });
});
