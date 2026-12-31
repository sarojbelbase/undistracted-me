import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import { RailTabs } from '../../../app/components/ui/RailTabs';

const TABS = ['general', 'appearance', 'widgets', 'focusMode', 'notch'].map((id) => ({
  id,
  label: id,
  icon: <span />,
}));

// jsdom has no layout: give the rail a width of 300 and a row of 500, and put
// each tab 100px wide, one after the other.
const layout = (rail) => {
  Object.defineProperty(rail, 'clientWidth', { configurable: true, value: 300 });
  Object.defineProperty(rail, 'scrollWidth', { configurable: true, value: 500 });
  rail.getBoundingClientRect = () => ({ left: 0, width: 300, right: 300, top: 0, bottom: 0, height: 0 });
  const tabs = [...rail.querySelectorAll('[role="tab"]')];
  tabs.forEach((tab, i) => {
    tab.getBoundingClientRect = () => ({ left: i * 100 - 150, width: 100, right: i * 100 - 50, top: 0, bottom: 0, height: 0 });
  });
  return rail;
};

describe('RailTabs on a phone', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('moves a rail wider than its box so the picked tab is in the middle', () => {
    const { rerender, container } = render(
      <RailTabs tabs={TABS} active="general" onChange={() => {}} ariaLabel="Sections" />,
    );
    const rail = layout(container.querySelector('nav'));
    // The fourth tab (index 3) sits at 150 to 250 in the row, so its middle is
    // 200; the box's middle is 150. The rail moves by 50.
    rerender(<RailTabs tabs={TABS} active="focusMode" onChange={() => {}} ariaLabel="Sections" />);
    expect(rail.scrollLeft).toBe(50);
  });

  it('leaves a rail that fits its box alone', () => {
    const { rerender, container } = render(
      <RailTabs tabs={TABS} active="general" onChange={() => {}} ariaLabel="Sections" />,
    );
    const rail = container.querySelector('nav');
    Object.defineProperty(rail, 'clientWidth', { configurable: true, value: 300 });
    Object.defineProperty(rail, 'scrollWidth', { configurable: true, value: 300 });
    rail.scrollLeft = 0;
    rerender(<RailTabs tabs={TABS} active="notch" onChange={() => {}} ariaLabel="Sections" />);
    expect(rail.scrollLeft).toBe(0);
  });
});
