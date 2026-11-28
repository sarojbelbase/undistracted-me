/**
 * Tests for app/components/ui/ProfileChip.jsx (P2-01).
 *
 * The profiles store and theme reader are mocked so the visibility rule
 * (hidden until two or more profiles exist) and the active-name label are
 * tested in isolation, with no extension APIs.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  state: {
    profiles: [],
    activeId: 'default',
  },
}));

vi.mock('../../../app/profiles/useProfilesStore', () => ({
  useProfilesStore: (selector) => selector(mocks.state),
}));

vi.mock('../../../app/hooks/useAutoTheme', () => ({
  useAutoTheme: () => 'light',
}));

import { ProfileChip } from '../../../app/components/ui/ProfileChip';

beforeEach(() => {
  mocks.state.profiles = [];
  mocks.state.activeId = 'default';
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('ProfileChip: visibility rule', () => {
  it('renders nothing when no profiles exist', () => {
    mocks.state.profiles = [];
    const { container } = render(<ProfileChip />);

    expect(container.querySelector('button')).toBeNull();
  });

  it('renders nothing with a single profile', () => {
    mocks.state.profiles = [{ id: 'default', name: 'Default', color: 'Matte Black' }];
    const { container } = render(<ProfileChip />);

    expect(container.querySelector('button')).toBeNull();
  });

  it('renders the active profile name once two or more profiles exist', () => {
    mocks.state.profiles = [
      { id: 'default', name: 'Default', color: 'Matte Black' },
      { id: 'work', name: 'Work', color: 'Strawberry' },
    ];
    mocks.state.activeId = 'work';
    render(<ProfileChip />);

    // The chip is a single button whose accessible name is the active profile.
    expect(screen.getByRole('button', { name: 'Work' })).toBeTruthy();
  });
});
