/**
 * Occasions: what one is called and the people you added in the settings.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('../../../app/components/ui/Snackbar', () => ({ snackbar: vi.fn() }));

import { snackbar } from '../../../app/components/ui/Snackbar';
import { useGoogleAccountStore } from '../../../app/store/useGoogleAccountStore';
import { loadManualBirthdays } from '../../../app/utilities/googleContacts';
import { OccasionsSettings } from '../../../app/widgets/occasions/Settings';
import { dayLabel, occasionTitle } from '../../../app/widgets/occasions/utils';

const own = (id, name, month, day = 5, type = 'birthday') => ({ id, name, type, month, day, _source: 'manual' });
const names = () => within(screen.getByRole('list', { name: 'Added by you' }))
  .getAllByRole('button', { name: /^Edit/ }).map((b) => b.getAttribute('aria-label').slice(5));

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  useGoogleAccountStore.setState({ connected: false, profile: null });
});

describe('what an occasion is called', () => {
  it.each([
    [{ name: 'Asha', type: 'birthday' }, "Asha's birthday"],
    [{ name: 'Grandparents', type: 'anniversary' }, "Grandparents' anniversary"],
    [{ name: 'Moving day', type: 'other', _source: 'manual' }, 'Moving day'],
    [{ name: 'Asha', type: 'other' }, "Asha's special day"],
    [{ name: 'Our anniversary', type: 'anniversary' }, 'Our anniversary'],
  ])('%o is "%s"', (entry, title) => expect(occasionTitle(entry)).toBe(title));

  it('says the day without a year, February 29 too', () => {
    expect(dayLabel({ month: 2, day: 29 })).toBe('February 29');
  });
});

describe('settings', () => {
  it('lists your people by date, a page at a time', () => {
    localStorage.setItem('birthdays_manual', JSON.stringify([
      own('a', 'Nina', 9), own('b', 'Asha', 1), own('c', 'Ravi', 4), own('d', 'Sita', 6), own('e', 'Hari', 2),
    ]));
    render(<OccasionsSettings />);
    expect(names()).toEqual(["Asha's birthday", "Hari's birthday", "Ravi's birthday", "Sita's birthday"]);
    fireEvent.click(screen.getByRole('button', { name: 'Next people' }));
    expect(names()).toEqual(["Nina's birthday"]);

    // The page it was on is gone with its last person.
    fireEvent.click(screen.getByRole('button', { name: "Remove Nina's birthday" }));
    expect(names()).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Next people' })).toBeNull();
  });

  it('brings a removed one back with Undo', () => {
    localStorage.setItem('birthdays_manual', JSON.stringify([own('a', 'Nina', 9)]));
    render(<OccasionsSettings />);
    fireEvent.click(screen.getByRole('button', { name: "Remove Nina's birthday" }));
    expect(loadManualBirthdays()).toEqual([]);
    snackbar.mock.lastCall[1].onAction();
    expect(loadManualBirthdays()).toEqual([expect.objectContaining({ name: 'Nina', month: 9, day: 5 })]);
  });

  it('opens one to change it', async () => {
    localStorage.setItem('birthdays_manual', JSON.stringify([own('a', 'Nina', 9)]));
    render(<OccasionsSettings />);
    fireEvent.click(screen.getByRole('button', { name: "Edit Nina's birthday" }));
    expect(await screen.findByRole('dialog', { name: 'Edit special day' })).toBeInTheDocument();
  });

  it('says once who is signed in', () => {
    useGoogleAccountStore.setState({ connected: true, profile: { email: 'maya@example.com' } });
    render(<OccasionsSettings />);
    expect(screen.getByText('Connected as maya@example.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Google Contacts' })).toBeInTheDocument();
  });
});
