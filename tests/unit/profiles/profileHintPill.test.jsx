/**
 * Tests for app/components/ui/ProfileHintPill.jsx (P3-05).
 *
 * The profiles store is mocked so the visibility rule (two or more profiles)
 * and the device-local dismissal flag are tested in isolation.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  state: { profiles: [] },
}));

vi.mock('../../../app/profiles/useProfilesStore', () => ({
  useProfilesStore: (selector) => selector(mocks.state),
}));

import { ProfileHintPill } from '../../../app/components/ui/ProfileHintPill';

const TWO_PROFILES = [
  { id: 'default', name: 'Default', color: 'Matte Black' },
  { id: 'work', name: 'Work', color: 'Strawberry' },
];

beforeEach(() => {
  mocks.state.profiles = [];
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('ProfileHintPill: gating', () => {
  it('renders nothing with a single profile', () => {
    mocks.state.profiles = [TWO_PROFILES[0]];
    const { container } = render(<ProfileHintPill />);

    expect(container.querySelector('button')).toBeNull();
  });

  it('renders the hint once two or more profiles exist', () => {
    mocks.state.profiles = TWO_PROFILES;
    render(<ProfileHintPill />);

    expect(screen.getByText('New: Profiles. Quiet rooms for work and study.')).toBeTruthy();
  });

  it('stays hidden when the device-local flag is already set', () => {
    mocks.state.profiles = TWO_PROFILES;
    localStorage.setItem('um_profile_hint_seen', '1');
    const { container } = render(<ProfileHintPill />);

    expect(container.querySelector('button')).toBeNull();
  });
});

describe('ProfileHintPill: dismissal', () => {
  it('hides on click and writes the device-local flag', () => {
    mocks.state.profiles = TWO_PROFILES;
    render(<ProfileHintPill />);

    fireEvent.click(screen.getByRole('button', { name: /New: Profiles/ }));

    expect(screen.queryByText('New: Profiles. Quiet rooms for work and study.')).toBeNull();
    expect(localStorage.getItem('um_profile_hint_seen')).toBe('1');
  });

  it('is keyboard focusable with an accessible dismiss label', () => {
    mocks.state.profiles = TWO_PROFILES;
    render(<ProfileHintPill />);

    const btn = screen.getByRole('button', { name: /Dismiss hint/ });
    btn.focus();
    expect(document.activeElement).toBe(btn);
  });
});
