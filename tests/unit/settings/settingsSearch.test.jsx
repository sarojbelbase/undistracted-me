/** Settings search in the dialog: keys, focus, landing on a setting, empty state. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Settings } from '../../../app/components/Settings';
import { useSettingsStore } from '../../../app/store';

const initialState = useSettingsStore.getState();
const field = () => screen.getByRole('combobox', { name: 'Search settings' });
const selected = () => screen.getByRole('option', { selected: true });

function open(props) {
  const onClose = vi.fn();
  const view = render(<Settings onClose={onClose} {...props} />);
  return { user: userEvent.setup(), onClose, ...view };
}

describe('Settings search', () => {
  afterEach(() => useSettingsStore.setState(initialState, true));

  it('opens ready to type and shows matches in place of the tab', async () => {
    const { user } = open();
    expect(field()).toHaveFocus();
    await user.keyboard('layout');
    expect(await screen.findByRole('listbox', { name: 'Matching settings' })).toBeInTheDocument();
    expect(screen.queryByRole('tabpanel')).toBeNull();
    expect(screen.queryByRole('tab', { selected: true })).toBeNull();
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent(/settings found/);
  });

  it('moves with the arrows, wraps and says which row is active', async () => {
    const { user } = open();
    await user.keyboard('layout');
    const options = await screen.findAllByRole('option');
    expect(selected()).toBe(options[0]);
    await user.keyboard('{ArrowUp}');
    expect(selected()).toBe(options.at(-1));
    expect(field()).toHaveAttribute('aria-activedescendant', options.at(-1).id);
    await user.keyboard('{ArrowDown}');
    expect(selected()).toBe(options[0]);
    expect(field()).toHaveFocus();
  });

  it('lands on the setting with Enter, also in a lazy tab', async () => {
    const { user } = open();
    await user.keyboard('reset layout');
    await screen.findAllByRole('option');
    await user.keyboard('{Enter}');
    expect(screen.getByRole('tab', { name: 'Widgets' })).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-setting', 'reset-layout'));
    expect(document.activeElement).toHaveClass('settings-flash');
    expect(field()).toHaveValue('');
  });

  it('lands with a click, and twice on the same setting', async () => {
    const { user } = open();
    for (let i = 0; i < 2; i += 1) {
      await user.click(field());
      await user.keyboard('accent');
      await user.click((await screen.findAllByRole('option'))[0]);
      await waitFor(() => expect(document.activeElement).toHaveAttribute('data-setting', 'accent'));
    }
  });

  it('lands on the switch while the setting itself is hidden', async () => {
    useSettingsStore.setState({ focusSearchBar: false });
    const { user } = open({ initialTab: 'about' });
    await user.keyboard('web suggestions');
    await screen.findAllByRole('option');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-setting', 'focus-search-bar'));
  });

  it('puts focus on the rail when the match is a whole tab', async () => {
    const { user } = open();
    await user.keyboard('routines');
    await screen.findAllByRole('option');
    await user.keyboard('{Enter}');
    expect(screen.getByRole('tab', { name: 'Routines' })).toHaveFocus();
  });

  it('clears with Escape first and closes with the next one', async () => {
    const { user, onClose } = open();
    await user.keyboard('theme');
    await screen.findAllByRole('option');
    await user.keyboard('{Escape}');
    expect(field()).toHaveValue('');
    expect(field()).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('takes "/" from anywhere except another text field', async () => {
    const { user } = open({ initialTab: 'blockedSites' });
    await user.click(await screen.findByRole('button', { name: 'Add site' }));
    const site = screen.getByRole('textbox', { name: 'Address' });
    await user.type(site, 'a/b');
    expect(site).toHaveValue('a/b');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    screen.getByRole('tab', { name: 'Blocked sites' }).focus();
    await user.keyboard('/');
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue('');
  });

  it('leaves the keys to a dialog on top', async () => {
    const { user } = open();
    await user.keyboard('theme');
    await screen.findAllByRole('option');
    const top = document.createElement('dialog');
    top.setAttribute('open', '');
    document.body.append(top);
    await user.keyboard('{Escape}');
    expect(field()).toHaveValue('theme');
    top.remove();
  });

  it('says so when nothing matches', async () => {
    const { user } = open();
    await user.keyboard('zebra');
    expect(await screen.findByText('No settings match "zebra"')).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(field()).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
  });

  it('opens a tab from the rail while searching', async () => {
    const { user } = open();
    await user.keyboard('theme');
    await screen.findAllByRole('option');
    await user.click(screen.getByRole('tab', { name: 'Appearance' }));
    expect(field()).toHaveValue('');
    expect(screen.getByRole('tabpanel', { name: 'Appearance' })).toBeInTheDocument();
  });
});

describe('links into Settings', () => {
  it('sends an old tab id to the setting that moved', async () => {
    open({ initialTab: 'privacy' });
    expect(screen.getByRole('tab', { name: 'About & privacy' })).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-setting', 'permissions'));
  });

  it('follows a new link while it is open', async () => {
    const { rerender } = open();
    rerender(<Settings onClose={() => {}} initialTab="flows" />);
    expect(screen.getByRole('tab', { name: 'Flows' })).toHaveAttribute('aria-selected', 'true');
  });
});
