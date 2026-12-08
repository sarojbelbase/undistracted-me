/**
 * Widgets dialog (app/widgets/WidgetCatalog.jsx).
 *
 * The Widgets button opens the universal expanded view (ExpandedShell) instead
 * of the old right-hand drawer. These tests pin the behaviour the drawer had,
 * so nothing was lost in the move: browse by category, add / remove one,
 * Add all, Remove all, the "This profile" add scope, close + Escape; plus what
 * the dialog adds: search and a confirmed "Remove all".
 *
 * Uses the REAL widget registry, icons and shared ui components.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

// The instances store imports the registry; mock it so the real store never
// initialises. addScoped reads `getState()` from it for "This profile" adds.
const storeState = { instances: [] };
vi.mock('../../../app/store/useWidgetInstancesStore', () => ({
  useWidgetInstancesStore: Object.assign(
    vi.fn((selector) => (typeof selector === 'function' ? selector(storeState) : storeState)),
    { getState: () => storeState },
  ),
}));

import { WidgetCatalog } from '../../../app/widgets/WidgetCatalog';
import { WIDGET_REGISTRY } from '../../../app/widgets/index.js';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';
import { createDefaultProfile, createPresetProfile } from '../../../app/profiles/defaults';

const titleOf = (type) => WIDGET_REGISTRY.find((w) => w.type === type).title;
const firstOfCategory = (category) => WIDGET_REGISTRY.find((w) => w.category === category);

describe('WidgetCatalog (Widgets dialog)', () => {
  let onAddInstance, onRemoveInstance, onClose;

  beforeEach(() => {
    localStorage.clear();
    storeState.instances = [];
    onAddInstance = vi.fn(() => 'new_1');
    onRemoveInstance = vi.fn();
    onClose = vi.fn();
    useProfilesStore.setState({ profiles: [createDefaultProfile()], activeId: 'default' });
  });

  const renderCatalog = (instances = []) =>
    render(
      <WidgetCatalog
        instances={instances}
        onAddInstance={onAddInstance}
        onRemoveInstance={onRemoveInstance}
        onClose={onClose}
      />,
    );

  it('opens as a dialog named Widgets (the shared expanded view, not a drawer)', () => {
    renderCatalog();
    expect(screen.getByRole('dialog', { name: 'Widgets' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Widget categories' })).toBeTruthy();
  });

  it('lists widgets, grouped by category in the All view', () => {
    renderCatalog();
    expect(screen.getByText(titleOf('clock'))).toBeTruthy();
    expect(screen.getByText(titleOf('calendar'))).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 3 }).length).toBeGreaterThan(1);
  });

  it('rail categories filter the list', () => {
    renderCatalog();
    const time = firstOfCategory('time');
    const other = WIDGET_REGISTRY.find((w) => w.category !== 'time');
    const rail = screen.getByRole('navigation', { name: 'Widget categories' });
    fireEvent.click(within(rail).getByText('Time & Date'));
    expect(screen.getByText(time.title)).toBeTruthy();
    expect(screen.queryByText(other.title)).toBeNull();
  });

  it('search looks across every category and shows an empty state', () => {
    renderCatalog();
    const search = screen.getByPlaceholderText('Search widgets');
    const target = WIDGET_REGISTRY.find((w) => w.category !== 'time');
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Widget categories' })).getByText('Time & Date'));
    fireEvent.change(search, { target: { value: target.title } });
    expect(screen.getByText(target.title)).toBeTruthy(); // found despite the Time filter
    fireEvent.change(search, { target: { value: 'zzzz-no-such-widget' } });
    expect(screen.getByText('No widgets found')).toBeTruthy();
  });

  it('+ calls onAddInstance with the widget type', () => {
    renderCatalog();
    fireEvent.click(screen.getAllByRole('button', { name: /^Add to canvas|^Add \(limited support\)/ })[0]);
    expect(onAddInstance).toHaveBeenCalledWith(WIDGET_REGISTRY.find((w) => w.category === 'time').type);
  });

  it('shows the count and − removes the LAST instance of that type', () => {
    renderCatalog([
      { id: 'clock_1', type: 'clock' },
      { id: 'clock_2', type: 'clock' },
    ]);
    const group = screen.getByRole('group', { name: `${titleOf('clock')} on canvas` });
    expect(within(group).getByText('2')).toBeTruthy();
    fireEvent.click(within(group).getByRole('button', { name: 'Remove one' }));
    expect(onRemoveInstance).toHaveBeenCalledWith('clock_2');
  });

  it('Add all adds every supported widget not already on the canvas', () => {
    renderCatalog([{ id: 'clock_1', type: 'clock' }]);
    fireEvent.click(screen.getByRole('button', { name: /Add all/ }));
    const added = onAddInstance.mock.calls.map(([t]) => t);
    expect(added).not.toContain('clock');
    expect(added.length).toBeGreaterThan(0);
  });

  it('Add all is disabled when everything is already on the canvas', () => {
    renderCatalog(WIDGET_REGISTRY.map((w, i) => ({ id: `i${i}`, type: w.type })));
    expect(screen.getByRole('button', { name: /Add all/ }).disabled).toBe(true);
  });

  it('Remove all needs a second click to confirm, then removes every instance', () => {
    renderCatalog([
      { id: 'clock_1', type: 'clock' },
      { id: 'date_1', type: 'dateToday' },
    ]);
    fireEvent.click(screen.getByLabelText('Remove all widgets'));
    expect(onRemoveInstance).not.toHaveBeenCalled(); // first click only arms it
    fireEvent.click(screen.getByLabelText('Confirm: click again to proceed'));
    expect(onRemoveInstance).toHaveBeenCalledWith('clock_1');
    expect(onRemoveInstance).toHaveBeenCalledWith('date_1');
  });

  it('Remove all is disabled when there are no instances', () => {
    renderCatalog([]);
    expect(screen.getByLabelText('Remove all widgets').disabled).toBe(true);
  });

  it('keeps the Buy Me Momo link', () => {
    renderCatalog();
    expect(screen.getByRole('link', { name: /Buy Me Momo/ })).toBeTruthy();
  });

  it('close button and Escape both call onClose', () => {
    renderCatalog();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  // Regression: the old drawer called useWidgetInstancesStore.getState() without
  // importing it, so adding with "This profile" selected threw a ReferenceError.
  it('"This profile" scope adds without throwing and hides the widget in other profiles', () => {
    const study = createPresetProfile('study');
    useProfilesStore.setState({ profiles: [createDefaultProfile(), study], activeId: study.id });
    storeState.instances = [{ id: 'new_1', type: 'clock' }];

    renderCatalog();
    fireEvent.click(screen.getByRole('radio', { name: 'This profile' }));
    expect(() =>
      fireEvent.click(screen.getAllByRole('button', { name: /^Add to canvas|^Add \(limited support\)/ })[0]),
    ).not.toThrow();
    expect(onAddInstance).toHaveBeenCalled();
    const def = useProfilesStore.getState().profiles.find((p) => p.id === 'default');
    expect(def.widgets?.visible).toBeTruthy(); // Default now hides the scoped widget
  });
});
