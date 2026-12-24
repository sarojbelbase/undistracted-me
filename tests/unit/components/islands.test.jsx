/** The islands in the top corners: the profile stands alone, "Offline" comes and goes. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModeDock, FocusDock } from '../../../app/components/ModeDock';
import { ControlCluster } from '../../../app/components/ui/ControlCluster';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';
import { useSyncStore } from '../../../app/sync/useSyncStore';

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
  });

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
