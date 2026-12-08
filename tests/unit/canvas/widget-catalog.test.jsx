/**
 * Widgets dialog (app/widgets/WidgetCatalog.jsx).
 *
 * The Widgets button opens the universal expanded view (ExpandedShell) as a
 * gallery: category tabs, preview cards, a pinned action bar. These tests pin
 * what the old drawer did so nothing was lost (browse by category, add or remove
 * one, Add all, Remove all, the "This profile" add scope, close and Escape, the
 * Momo link) and what the gallery adds (search, an "On canvas" view, intent
 * groups, previews).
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
const ADD_BTN = /^Add to canvas|^Add \(limited support\)/;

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
  const tab = (name) => within(screen.getByRole('tablist', { name: 'Widget categories' })).getByRole('tab', { name });

  it('opens as a dialog named Widgets, with the header saying what it counts', () => {
    renderCatalog([{ id: 'clock_1', type: 'clock' }]);
    expect(screen.getByRole('dialog', { name: 'Widgets' })).toBeTruthy();
    expect(screen.getByText('1 on canvas')).toBeTruthy();
  });

  it('offers All, On canvas, then six intent groups', () => {
    renderCatalog();
    const names = within(screen.getByRole('tablist', { name: 'Widget categories' }))
      .getAllByRole('tab')
      .map((t) => t.querySelector('.um-pilltabs__label').textContent);
    expect(names).toEqual(['All', 'On canvas', 'Time & date', 'Focus', 'Plan ahead', 'Money', 'Info & media', 'Links & saves']);
  });

  it('All lists every widget, grouped under a heading per group', () => {
    renderCatalog();
    expect(screen.getAllByRole('listitem').filter((li) => li.classList.contains('wc-card'))).toHaveLength(WIDGET_REGISTRY.length);
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Time & date', 'Focus', 'Plan ahead', 'Money', 'Info & media', 'Links & saves',
    ]);
  });

  it('a group tab shows only that group', () => {
    renderCatalog();
    fireEvent.click(tab(/Money/));
    expect(screen.getByText(titleOf('expense'))).toBeTruthy();
    expect(screen.getByText(titleOf('stock'))).toBeTruthy();
    expect(screen.queryByText(titleOf('clock'))).toBeNull();
    expect(tab(/Money/).getAttribute('aria-selected')).toBe('true');
  });

  it('tabs move with the arrow keys', () => {
    renderCatalog();
    fireEvent.keyDown(tab(/^All/), { key: 'ArrowRight' });
    expect(tab(/On canvas/).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tab(/On canvas/), { key: 'End' });
    expect(tab(/Links & saves/).getAttribute('aria-selected')).toBe('true');
  });

  it('On canvas shows only what you have, in one flat gallery', () => {
    renderCatalog([{ id: 'clock_1', type: 'clock' }, { id: 'tasks_1', type: 'tasks' }]);
    fireEvent.click(tab(/On canvas/));
    expect(screen.getByText(titleOf('clock'))).toBeTruthy();
    expect(screen.getByText(titleOf('tasks'))).toBeTruthy();
    expect(screen.queryByText(titleOf('weather'))).toBeNull();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
  });

  it('On canvas is an empty state with a way back when nothing is added', () => {
    renderCatalog([]);
    fireEvent.click(tab(/On canvas/));
    expect(screen.getByText('Your canvas is empty')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Browse widgets' }));
    expect(tab(/^All/).getAttribute('aria-selected')).toBe('true');
  });

  it('search looks across every group, then shows an empty state', () => {
    renderCatalog();
    const search = screen.getByPlaceholderText('Search widgets');
    fireEvent.click(tab(/Money/));
    fireEvent.change(search, { target: { value: 'weather' } });
    expect(screen.getByText(titleOf('weather'))).toBeTruthy(); // found despite the Money tab
    fireEvent.change(search, { target: { value: 'zzzz-no-such-widget' } });
    expect(screen.getByText('No widgets found')).toBeTruthy();
  });

  it('Escape in a filled search clears it and does NOT close the dialog', () => {
    renderCatalog();
    const search = screen.getByPlaceholderText('Search widgets');
    fireEvent.change(search, { target: { value: 'clock' } });
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(search.value).toBe('');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('every card shows a preview at the widget shape', () => {
    renderCatalog();
    const frames = document.querySelectorAll('.wc-card .wcp');
    expect(frames).toHaveLength(WIDGET_REGISTRY.length);
    const clock = WIDGET_REGISTRY.find((w) => w.type === 'clock');
    expect(frames[0].style.getPropertyValue('--r')).toBe(String(clock.w / clock.h));
  });

  it('+ adds the widget by type', () => {
    renderCatalog();
    fireEvent.click(screen.getAllByRole('button', { name: ADD_BTN })[0]);
    expect(onAddInstance).toHaveBeenCalledWith('clock'); // first card: Time & date, Clock
  });

  it('shows the count and − removes the LAST instance of that type', () => {
    renderCatalog([{ id: 'clock_1', type: 'clock' }, { id: 'clock_2', type: 'clock' }]);
    const group = screen.getByRole('group', { name: `${titleOf('clock')} on canvas` });
    expect(within(group).getByText('2')).toBeTruthy();
    expect(screen.getByText('On canvas · 2')).toBeTruthy();
    fireEvent.click(within(group).getByRole('button', { name: 'Remove one' }));
    expect(onRemoveInstance).toHaveBeenCalledWith('clock_2');
  });

  it('Add all adds every supported widget not already on the canvas, and says how many are left', () => {
    renderCatalog([{ id: 'clock_1', type: 'clock' }]);
    expect(screen.getByText(/^\d+ more to add$/)).toBeTruthy(); // unsupported-here widgets are not counted
    fireEvent.click(screen.getByRole('button', { name: 'Add all' }));
    const added = onAddInstance.mock.calls.map(([t]) => t);
    expect(added).not.toContain('clock');
    expect(added.length).toBeGreaterThan(0);
  });

  it('Add all is disabled when everything is already on the canvas', () => {
    renderCatalog(WIDGET_REGISTRY.map((w, i) => ({ id: `i${i}`, type: w.type })));
    expect(screen.getByRole('button', { name: 'Add all' }).disabled).toBe(true);
    expect(screen.getByText('Every widget is on your canvas')).toBeTruthy();
  });

  it('Remove all needs a second click to confirm, then removes every instance', () => {
    renderCatalog([{ id: 'clock_1', type: 'clock' }, { id: 'date_1', type: 'dateToday' }]);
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

  it('close button, Done and Escape all call onClose', () => {
    renderCatalog();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  // Regression: the original drawer called useWidgetInstancesStore.getState()
  // without importing it, so "This profile" adds threw a ReferenceError.
  it('"This profile" scope adds without throwing and hides the widget in other profiles', () => {
    const study = createPresetProfile('study');
    useProfilesStore.setState({ profiles: [createDefaultProfile(), study], activeId: study.id });
    storeState.instances = [{ id: 'new_1', type: 'clock' }];

    renderCatalog();
    fireEvent.click(screen.getByRole('radio', { name: 'This profile' }));
    expect(() => fireEvent.click(screen.getAllByRole('button', { name: ADD_BTN })[0])).not.toThrow();
    expect(onAddInstance).toHaveBeenCalled();
    const def = useProfilesStore.getState().profiles.find((p) => p.id === 'default');
    expect(def.widgets?.visible).toBeTruthy(); // Default now hides the scoped widget
  });
});
