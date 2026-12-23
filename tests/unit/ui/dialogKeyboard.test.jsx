/** Keyboard rules shared by the settings dialogs: rail groups, focus trap, nested Escape. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen, act } from '@testing-library/react';
import { Modal } from '../../../app/components/ui/Modal';
import { RailTabs } from '../../../app/components/ui/RailTabs';
import { useSettingsPanel } from '../../../app/hooks/useSettingsPanel';

describe('RailTabs groups', () => {
  const TABS = [
    { id: 'a', group: 'one', label: 'A', icon: <span /> },
    { id: 'b', group: 'one', label: 'B', icon: <span /> },
    { id: 'c', group: 'two', label: 'C', icon: <span /> },
  ];
  const rail = (props) => render(
    <RailTabs tabs={TABS} active="a" onChange={() => {}} ariaLabel="Sections" {...props} />,
  );

  it('names each group once, above its first tab', () => {
    const { container } = rail({ groupLabels: { one: 'First', two: 'Second' } });
    const labels = [...container.querySelectorAll('.settings-rail__group')].map((el) => el.textContent);
    expect(labels).toEqual(['First', 'Second']);
    expect(container.querySelector('.settings-rail__sep')).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });

  it('keeps the hairline for groups without names', () => {
    const { container } = rail();
    expect(container.querySelectorAll('.settings-rail__sep')).toHaveLength(1);
    expect(container.querySelector('.settings-rail__group')).toBeNull();
  });

  it('stays reachable with Tab when no tab is active', () => {
    rail({ active: null });
    expect(screen.queryByRole('tab', { selected: true })).toBeNull();
    expect(screen.getAllByRole('tab').map((tab) => tab.tabIndex)).toEqual([0, -1, -1]);
  });
});

describe('Modal focus trap', () => {
  const layout = vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}]);
  afterEach(() => layout.mockClear());

  it('wraps at the last control Tab can really reach', () => {
    render(
      <Modal onClose={() => {}} ariaLabel="Test">
        <button type="button">First</button>
        <button type="button">Last</button>
        <button type="button" tabIndex={-1}>Roving</button>
        <div inert><button type="button">Inert</button></div>
      </Modal>,
    );
    screen.getByText('Last').focus();
    fireEvent.keyDown(document.activeElement, { key: 'Tab' });
    expect(screen.getByText('First')).toHaveFocus();
    fireEvent.keyDown(document.activeElement, { key: 'Tab', shiftKey: true });
    expect(screen.getByText('Last')).toHaveFocus();
  });
});

describe('useSettingsPanel', () => {
  it('leaves Escape to a dialog stacked on Settings', () => {
    const { result } = renderHook(() => useSettingsPanel());
    act(() => result.current.openAtTab('profiles'));
    const dialogs = [0, 1].map(() => {
      const el = document.createElement('dialog');
      el.setAttribute('open', '');
      document.body.append(el);
      return el;
    });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(result.current.showSettings).toBe(true);
    dialogs[1].remove();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(result.current.showSettings).toBe(false);
    dialogs[0].remove();
  });
});
