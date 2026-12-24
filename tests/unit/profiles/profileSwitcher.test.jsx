/** The popover behind the profile button: keys, rows and footer. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ProfileSwitcher } from '../../../app/components/ProfileSwitcher';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';

const anchor = { left: 100, top: 80, width: 60, height: 24, right: 160, bottom: 104 };
const switchTo = vi.fn();
const onClose = vi.fn();
const onManage = vi.fn();
const list = () => screen.getByRole('radiogroup');
const row = (name) => screen.getByRole('radio', { name });

beforeEach(() => {
  vi.clearAllMocks();
  useProfilesStore.setState({
    switchTo,
    activeId: 'g1',
    profiles: [
      { id: 'home', name: 'Lotus', color: 'Rose', icon: 'lotus', home: true, account: null },
      { id: 'g1', name: 'Work', color: 'Mint', icon: 'briefcase', account: { email: 'sam@acme.test' } },
      { id: 'g2', name: 'Personal', color: 'Cyan', icon: 'person', account: { email: 'sam@gmail.com' } },
    ],
  });
  render(<ProfileSwitcher anchor={anchor} onClose={onClose} onManage={onManage} status="Synced just now" />);
});
afterEach(cleanup);

it('starts on the profile in use and shows whose each one is', () => {
  expect(row(/Work/)).toBe(document.activeElement);
  expect(row(/Work/).getAttribute('aria-checked')).toBe('true');
  expect(row(/Personal/).textContent).toContain('sam@gmail.com');
  expect(row(/Lotus/).textContent).toContain('Not signed in');
  expect(screen.getByText('Synced just now')).toBeTruthy();
});

it('moves with numbers and arrows, round the ends', () => {
  const at = (key) => {
    fireEvent.keyDown(list(), { key });
    return document.activeElement;
  };
  expect(at('3')).toBe(row(/Personal/));
  expect(at('ArrowDown')).toBe(row(/Lotus/));
  expect(at('ArrowUp')).toBe(row(/Personal/));
  expect(at('Home')).toBe(row(/Lotus/));
  expect(at('9')).toBe(row(/Lotus/));
  expect(switchTo).not.toHaveBeenCalled();
});

it('switches to another one, and just closes on the one in use', () => {
  fireEvent.click(row(/Personal/));
  expect(switchTo).toHaveBeenCalledWith('g2');
  fireEvent.click(row(/Work/));
  expect(switchTo).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(2);
});

it('opens Settings to add or manage, and Escape closes', () => {
  fireEvent.click(screen.getByRole('button', { name: 'Add profile' }));
  expect(onManage).toHaveBeenLastCalledWith('add');
  fireEvent.click(screen.getByRole('button', { name: 'Manage' }));
  expect(onManage).toHaveBeenLastCalledWith();
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(3);
});
