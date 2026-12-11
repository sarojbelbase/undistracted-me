/**
 * Glance widgets adapt to their size tier: the 1x1 tile keeps only the headline
 * (time, day number, ring) and drops secondary rows; the standard card is
 * unchanged.
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WidgetSizeContext } from '../../../app/widgets/WidgetSizeContext.jsx';
import { Widget as Clock } from '../../../app/widgets/clock/Widget.jsx';
import { Widget as DateToday } from '../../../app/widgets/dateToday/Widget.jsx';

const at = (tier, ui) => (
  <WidgetSizeContext.Provider value={{ cols: tier === 'xs' ? 1 : 2, rows: tier === 'xs' ? 1 : 2, tier }}>
    {ui}
  </WidgetSizeContext.Provider>
);

describe('Clock tiers', () => {
  it('shows the greeting on the standard card', () => {
    const { container } = render(at('m', <Clock id="c-m" />));
    expect(container.querySelector('.w-sub-bold')).not.toBeNull();
  });
  it('shows only the time on the 1x1 tile', () => {
    const { container } = render(at('xs', <Clock id="c-xs" />));
    expect(container.querySelector('.clk-main-time')).not.toBeNull();
    expect(container.querySelector('.w-sub-bold')).toBeNull();
    expect(container.querySelector('.clk-tz-section')).toBeNull();
  });
});

describe('Date Today tiers', () => {
  it('shows month and weekday on the standard card', () => {
    const { container } = render(at('m', <DateToday id="d-m" />));
    expect(container.querySelector('.w-title-bold')).not.toBeNull();
  });
  it('shows the day number without the month on the 1x1 tile', () => {
    const { container } = render(at('xs', <DateToday id="d-xs" />));
    expect(container.querySelector('.w-display')).not.toBeNull();
    expect(container.querySelector('.w-title-bold')).toBeNull();
  });
});

import { Widget as Bookmark } from '../../../app/widgets/bookmark/Widget.jsx';
import { useWidgetInstancesStore } from '../../../app/store/useWidgetInstancesStore';

describe('Bookmark tiers', () => {
  const grid = (cols, rows) => (
    <WidgetSizeContext.Provider value={{ cols, rows, tier: cols * rows > 1 ? 'l' : 'xs' }}>
      <Bookmark id="bm-grid" />
    </WidgetSizeContext.Provider>
  );

  it('shows an add tile and no links when empty at a bigger size', () => {
    render(grid(2, 2));
    expect(screen.getByRole('button', { name: 'Add a link' })).toBeTruthy();
  });

  it('lists several links as a grid on a bigger card', () => {
    useWidgetInstancesStore.getState().updateWidgetSetting('bm-grid2', 'links', [
      { url: 'https://a.com', name: 'Alpha', iconMode: 'letter' },
      { url: 'https://b.com', name: 'Beta', iconMode: 'letter' },
    ]);
    render(
      <WidgetSizeContext.Provider value={{ cols: 2, rows: 2, tier: 'm' }}>
        <Bookmark id="bm-grid2" />
      </WidgetSizeContext.Provider>,
    );
    expect(screen.getByRole('link', { name: 'Alpha' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Beta' })).toBeTruthy();
  });
});
