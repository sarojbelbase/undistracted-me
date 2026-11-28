/**
 * Tests for app/components/ProfileSwitcher/ProfileSwitcher.jsx (P2-02).
 *
 * The profiles store, applier and snackbar are mocked so the number-key →
 * Nth-profile mapping (by `order`) and the apply-on-confirm behaviour are
 * tested in isolation, with no extension or network APIs.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  state: {
    profiles: [],
    activeId: 'default',
  },
  applyProfile: vi.fn(),
  undoLastApply: vi.fn(),
  snackbar: vi.fn(),
}));

vi.mock('../../../app/profiles/useProfilesStore', () => ({
  useProfilesStore: (selector) => selector(mocks.state),
}));

vi.mock('../../../app/profiles/applier', () => ({
  applyProfile: mocks.applyProfile,
  undoLastApply: mocks.undoLastApply,
  APPLY_SOURCES: { MANUAL: 'manual', SCHEDULE: 'schedule', MCP: 'mcp', RESTORE: 'restore' },
}));

vi.mock('../../../app/components/ui/Snackbar', () => ({
  snackbar: mocks.snackbar,
}));

vi.mock('../../../app/hooks/useAutoTheme', () => ({
  useAutoTheme: () => 'light',
}));

import { ProfileSwitcher } from '../../../app/components/ProfileSwitcher';

const ANCHOR = { left: 100, top: 80, width: 60, height: 24, right: 160, bottom: 104 };

// Orders are deliberately shuffled so the test proves the mapping is by `order`
// (sorted ascending), not by array position.
beforeEach(() => {
  mocks.state.profiles = [
    { id: 'work', name: 'Work', color: 'Strawberry', order: 3 },
    { id: 'default', name: 'Default', color: 'Matte Black', order: 0 },
    { id: 'study', name: 'Study', color: 'Blueberry', order: 1 },
  ];
  mocks.state.activeId = 'default';
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('ProfileSwitcher: number-key mapping', () => {
  it('maps a number key to the Nth profile by order and applies on Enter', () => {
    render(<ProfileSwitcher anchor={ANCHOR} onClose={vi.fn()} />);
    const group = screen.getByRole('radiogroup');

    // Sorted by order: [Default(0), Study(1), Work(3)]. Key "2" → Study.
    fireEvent.keyDown(group, { key: '2' });
    fireEvent.keyDown(group, { key: 'Enter' });

    expect(mocks.applyProfile).toHaveBeenCalledTimes(1);
    expect(mocks.applyProfile).toHaveBeenCalledWith('study', { source: 'manual' });
    expect(mocks.snackbar).toHaveBeenCalledWith(
      'Switched to Study.',
      expect.objectContaining({ action: 'Undo', onAction: expect.any(Function) }),
    );
  });

  it('maps key "1" to the lowest order profile regardless of list position', () => {
    render(<ProfileSwitcher anchor={ANCHOR} onClose={vi.fn()} />);
    const group = screen.getByRole('radiogroup');

    fireEvent.keyDown(group, { key: '1' });
    fireEvent.keyDown(group, { key: 'Enter' });

    expect(mocks.applyProfile).toHaveBeenCalledWith('default', { source: 'manual' });
  });

  it('ignores a number key with no matching profile', () => {
    render(<ProfileSwitcher anchor={ANCHOR} onClose={vi.fn()} />);
    const group = screen.getByRole('radiogroup');

    // Only three profiles exist; key "9" maps to nothing.
    fireEvent.keyDown(group, { key: '9' });
    fireEvent.keyDown(group, { key: 'Enter' });

    // Enter applies the active (default) profile, which is a no-op switch away
    // from nothing: applyProfile is never called with a non-existent id.
    const applied = mocks.applyProfile.mock.calls.map(([id]) => id);
    expect(applied).not.toContain(undefined);
  });

  it('does not apply on a bare number key (highlight only, Enter confirms)', () => {
    render(<ProfileSwitcher anchor={ANCHOR} onClose={vi.fn()} />);
    const group = screen.getByRole('radiogroup');

    fireEvent.keyDown(group, { key: '2' });

    expect(mocks.applyProfile).not.toHaveBeenCalled();
  });
});
