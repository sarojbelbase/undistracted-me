/** The Retro color of a widget: automatic, picked in the ⋯ menu, on the card and in Focus Mode. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useSettingsStore } from '../../../app/store';
import { useWidgetInstancesStore } from '../../../app/store/useWidgetInstancesStore';
import { PanelTone } from '../../../app/components/FocusMode/PanelTone';
import { BaseWidget } from '../../../app/widgets/BaseWidget';
import { WidgetActionsContext } from '../../../app/widgets/WidgetActionsContext';
import { retroFill } from '../../../app/theme/retro';
import { useRetroPage } from '../../../app/widgets/useRetroCard';

globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

const ACTIONS = { id: 'clock', type: 'clock', duplicate: () => {} };
const show = () => render(
  <WidgetActionsContext.Provider value={ACTIONS}>
    <BaseWidget><p>card</p></BaseWidget>
  </WidgetActionsContext.Provider>,
);
const card = () => document.querySelector('.um-card');
const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Widget options' }));

beforeEach(() => {
  useSettingsStore.setState({ cardStyle: 'retro' });
  useWidgetInstancesStore.setState({ widgetSettings: {} });
});
afterEach(cleanup);

describe('the Retro color of a widget', () => {
  it('starts as the one of its type', () => {
    show();
    expect(card().style.getPropertyValue('--card-bg')).toBe(retroFill('clock'));
  });

  it('is picked in the menu, which stays open, and goes back to automatic', async () => {
    show();
    openMenu();
    fireEvent.click(await screen.findByRole('radio', { name: 'Teal' }));
    expect(card().style.getPropertyValue('--card-bg')).toBe('#80a4aa');
    expect(screen.getByRole('radio', { name: 'Teal' })).toBeChecked();

    fireEvent.click(screen.getByRole('radio', { name: 'Automatic' }));
    expect(card().style.getPropertyValue('--card-bg')).toBe(retroFill('clock'));
  });

  it('leaves the other styles alone', () => {
    useSettingsStore.setState({ cardStyle: 'glass' });
    show();
    expect(card().style.getPropertyValue('--w-mono')).toBe('');
    openMenu();
    expect(screen.queryByRole('radio', { name: 'Teal' })).toBeNull();
  });

  it('is the color of its panel in Focus Mode too', () => {
    useWidgetInstancesStore.setState({ widgetSettings: { clock: { retroColor: 'plum' } } });
    const { container, rerender } = render(<PanelTone type="clock"><p>panel</p></PanelTone>);
    expect(container.firstChild.style.getPropertyValue('--fm-card-bg')).toBe('#a299b8');

    useSettingsStore.setState({ cardStyle: 'paper' });
    rerender(<PanelTone type="clock"><p>panel</p></PanelTone>);
    expect(container.querySelector('[style*="--fm-card-bg"]')).toBeNull();
  });

  it('leaves the card with its own background after the style changes', () => {
    const { rerender } = show();
    useSettingsStore.setState({ cardStyle: 'glass' });
    rerender(
      <WidgetActionsContext.Provider value={ACTIONS}>
        <BaseWidget><p>card</p></BaseWidget>
      </WidgetActionsContext.Provider>,
    );
    expect(card().style.backgroundColor).toBe('var(--card-bg)');
    expect(card().style.backgroundImage).toBe('var(--card-texture, none)');
  });

  it('colors the full-screen note only with a color that was picked', () => {
    const page = () => renderHook(() => useRetroPage({ id: 'notes', type: 'notes' })).result.current;
    expect(page()).toBeUndefined();
    useWidgetInstancesStore.setState({ widgetSettings: { notes: { retroColor: 'teal' } } });
    expect(page()['--notes-page']).toBe('#80a4aa');
  });
});
