import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { RailTabs } from '../../../app/components/ui/RailTabs';

const TABS = [
  { id: 'general', label: 'General', icon: <span /> },
  { id: 'flows', label: 'Flows', icon: <span /> },
];

describe('RailTabs onPreload', () => {
  it('reports the tab id on hover and focus', () => {
    const onPreload = vi.fn();
    render(<RailTabs tabs={TABS} active="general" onChange={() => {}} ariaLabel="Sections" onPreload={onPreload} />);
    const flows = screen.getByRole('tab', { name: 'Flows' });
    fireEvent.pointerEnter(flows);
    fireEvent.focus(flows);
    expect(onPreload).toHaveBeenCalledTimes(2);
    expect(onPreload).toHaveBeenNthCalledWith(1, 'flows');
    expect(onPreload).toHaveBeenNthCalledWith(2, 'flows');
  });

  it('renders the same markup without onPreload', () => {
    const { container: a } = render(<RailTabs tabs={TABS} active="general" onChange={() => {}} ariaLabel="Sections" />);
    const { container: b } = render(<RailTabs tabs={TABS} active="general" onChange={() => {}} ariaLabel="Sections" onPreload={() => {}} />);
    expect(b.innerHTML).toBe(a.innerHTML);
  });
});
