import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Widgets } from '../../../app/components/settings/Widgets';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';
import { useUIStore } from '../../../app/store/useUIStore';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys';

const confirmReset = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Reset layout' }));
  fireEvent.click(screen.getByRole('button', { name: /confirm/i }));
};

describe('Reset layout', () => {
  beforeEach(() => {
    localStorage.clear();
    useProfilesStore.getState().reset();
  });

  it('forgets the saved positions and tells the grid once', () => {
    localStorage.setItem(STORAGE_KEYS.WIDGET_LAYOUT, '{"lg":[]}');
    const before = useUIStore.getState().layoutResetRequest;
    render(<Widgets />);
    confirmReset();
    expect(localStorage.getItem(STORAGE_KEYS.WIDGET_LAYOUT)).toBeNull();
    expect(useUIStore.getState().layoutResetRequest).toBe(before + 1);
  });

  it('clears the layout an active profile keeps for itself', () => {
    const { addProfile, setActiveId, setProfileLayout } = useProfilesStore.getState();
    addProfile('work');
    const { id } = useProfilesStore.getState().profiles.at(-1);
    setActiveId(id);
    setProfileLayout(id, { clock: { lg: { x: 3, y: 0, w: 4, h: 2 } } });
    const own = () => useProfilesStore.getState().profiles.find((p) => p.id === id).widgets.layouts;
    expect(Object.keys(own())).not.toHaveLength(0);
    render(<Widgets />);
    confirmReset();
    expect(own()).toEqual({});
  });
});
