/** The islands in the top corners: the profile stands alone, "Offline" comes and goes. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModeDock, FocusDock } from '../../../app/components/ModeDock';
import { ControlCluster } from '../../../app/components/ui/ControlCluster';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';
import { useSyncStore } from '../../../app/sync/useSyncStore';
import { useMailStore } from '../../../app/mail/useMailStore';
import { useSettingsStore } from '../../../app/store/useSettingsStore';

const one = { id: 'home', name: 'Personal', color: 'Rose', icon: 'lotus', home: true, account: null };
const two = { id: 'p2', name: 'Work', color: 'Blueberry', icon: 'briefcase', account: { email: 'sam@acme.test' } };
const before = useProfilesStore.getState();

const internet = (on) => act(() => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(on);
  globalThis.dispatchEvent(new Event(on ? 'online' : 'offline'));
});

describe('the islands', () => {
  beforeEach(() => useProfilesStore.setState({ profiles: [one, two], activeId: 'home' }));
  afterEach(() => {
    internet(true);
    vi.restoreAllMocks();
    useProfilesStore.setState(before, true);
    useSyncStore.setState({ state: 'off' });
    useMailStore.setState({ counts: {} });
    useSettingsStore.setState({ mailUnread: 'off' });
  });

  /** What the store knows once a count is on. */
  const mail = (counts) => {
    useSettingsStore.setState({ mailUnread: 'inbox' });
    useMailStore.setState({
      counts: Object.fromEntries(Object.entries(counts).map(([id, threads]) => [id, { threads, state: 'ok', scope: 'inbox', at: Date.now() }])),
    });
  };

  it('keeps the profile out of the modes and beside the controls', () => {
    const modes = render(<ModeDock />);
    expect(screen.getByRole('group', { name: 'Modes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Profile: Personal/ })).toBeNull();
    modes.unmount();
    render(<ControlCluster />);
    const profile = screen.getByRole('button', { name: /Profile: Personal/ });
    expect(screen.getByRole('group', { name: 'Controls' })).not.toContainElement(profile);
  });

  it('has no profile island while there is only one', () => {
    useProfilesStore.setState({ profiles: [one], activeId: 'home' });
    render(<ControlCluster />);
    expect(screen.queryByRole('button', { name: /Profile:/ })).toBeNull();
  });

  it('shows the only profile once it counts its mail, and opens the inbox', async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    useProfilesStore.setState({ profiles: [{ ...one, account: { email: 'sam@gmail.com' } }], activeId: 'home' });
    mail({ home: 2 });
    render(<ControlCluster />);
    expect(screen.getByRole('button', { name: /Profile: Personal/ })).toHaveTextContent('Personal');
    const count = screen.getByRole('button', { name: '2 unread. Open Gmail' });
    expect(count).toHaveTextContent('2 unread');
    await userEvent.click(count);
    expect(opened.mock.calls[0][0]).toBe('https://mail.google.com/mail/?authuser=sam%40gmail.com');
  });

  it('is quiet when all is read, and shortens what is endless', () => {
    mail({ home: 0 });
    const { unmount } = render(<FocusDock onExit={() => {}} />);
    expect(screen.getByRole('button', { name: 'No unread mail. Open Gmail' })).toHaveTextContent(/^$/);
    unmount();
    mail({ home: 14230 });
    render(<FocusDock onExit={() => {}} />);
    expect(screen.getByRole('button', { name: /^14230 unread/ })).toHaveTextContent('999+ unread');
  });

  it('counts the mail of the other profiles in the switcher', async () => {
    mail({ home: 0, p2: 7 });
    render(<ControlCluster />);
    await userEvent.click(screen.getByRole('button', { name: /Profile: Personal/ }));
    expect(screen.getByRole('radio', { name: /Work.*7 unread/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Personal/ })).not.toHaveTextContent('unread');
  });

  it('opens the switcher and says when sync needs the user', async () => {
    useSyncStore.setState({ state: 'signed_out' });
    render(<ControlCluster />);
    const profile = screen.getByRole('button', { name: /Sync needs you/ });
    await userEvent.click(profile);
    expect(profile).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('radio', { name: /Work/ })).toBeInTheDocument();
  });

  it.each([['the canvas', <ModeDock key="c" />], ['Focus Mode', <FocusDock key="f" onExit={() => {}} />]])(
    'says "Offline" on %s only while there is no internet',
    async (_name, dock) => {
      render(dock);
      const status = screen.getByRole('status');
      expect(status).toBeEmptyDOMElement();
      internet(false);
      expect(status).toHaveTextContent('Offline');
      await userEvent.hover(screen.getByRole('button', { name: /^Offline/ }));
      expect(screen.getByText(/saved on this device still works/)).toBeInTheDocument();
      internet(true);
      expect(status).toBeEmptyDOMElement();
    },
  );
});
