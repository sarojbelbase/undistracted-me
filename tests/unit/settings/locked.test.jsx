/**
 * A setting that another one decides about: it stays on screen with its value, cannot
 * be changed, says why and leads to the setting that decides.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Settings } from '../../../app/components/Settings';
import { Locked } from '../../../app/components/ui/Locked';
import { COPY } from '../../../app/components/settings/copy';
import { whereIs } from '../../../app/components/settings/settingsLock';
import { useSettingsStore } from '../../../app/store';

const initial = useSettingsStore.getState();
afterEach(() => {
  cleanup();
  useSettingsStore.setState(initial, true);
});

const WHY = 'Solid has its own';
const lock = () => screen.getByRole('button', { name: /locked/ });

describe('Locked', () => {
  const change = vi.fn();
  const go = { label: 'Go to Widget style', run: vi.fn() };
  const show = (props) => render(
    <Locked name="Accent" why={WHY} go={go} {...props}><button type="button" onClick={change}>Red</button></Locked>,
  );
  beforeEach(() => vi.clearAllMocks());

  it('names what is locked, why and where to go in one button', () => {
    show();
    expect(lock()).toHaveAccessibleName(`Accent: locked. ${WHY} Go to Widget style`);
    expect(screen.getByText('Red').parentElement).toHaveAttribute('inert');
  });

  it('says why under the mouse, and a click goes there', async () => {
    show();
    fireEvent.pointerEnter(lock(), { pointerType: 'mouse' });
    expect(await screen.findByText(WHY)).toBeInTheDocument();
    fireEvent.click(lock());
    expect(go.run).toHaveBeenCalledOnce();
    expect(screen.queryByText(WHY)).toBeNull();
  });

  it('says why at the first tap of a finger and goes at the second', () => {
    show();
    fireEvent.pointerEnter(lock(), { pointerType: 'touch' });
    expect(screen.queryByText(WHY)).toBeNull();
    fireEvent.click(lock());
    expect(screen.getByText(WHY)).toBeInTheDocument();
    expect(go.run).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Go to Widget style' }));
    expect(go.run).toHaveBeenCalledOnce();
  });

  it('closes its hint with Escape and leaves the dialog behind it open', () => {
    const behind = vi.fn();
    document.addEventListener('keydown', behind);
    show();
    fireEvent.click(lock());
    fireEvent.keyDown(lock(), { key: 'Escape' });
    expect(screen.queryByText(WHY)).toBeNull();
    expect(behind).not.toHaveBeenCalled();
    fireEvent.keyDown(lock(), { key: 'Escape' });
    expect(behind).toHaveBeenCalledOnce();
    document.removeEventListener('keydown', behind);
  });

  it('is not there while nothing locks it', () => {
    show({ when: false });
    expect(screen.queryByRole('button', { name: /locked/ })).toBeNull();
    fireEvent.click(screen.getByText('Red'));
    expect(change).toHaveBeenCalledOnce();
  });
});

describe('the words of a lock', () => {
  it('name a setting that exists', () => {
    const locked = Object.entries(COPY).flatMap(([tab, { rows = {}, text = {} }]) =>
      [...Object.entries(rows), ...Object.entries(text)].filter(([, row]) => row?.locked).map(([id, row]) => [`${tab}.${id}`, row]));
    // The access cards of the AI tab have a word called "locked" too, with nothing to go to.
    const lost = locked.filter(([id, row]) => id !== 'ai.groups' && !whereIs(row.needs).length);
    expect(locked.length).toBeGreaterThan(8);
    expect(lost.map(([id]) => id)).toEqual([]);
  });
});

describe('locks in Settings', () => {
  const row = (id) => document.querySelector(`[data-setting="${id}"]`);
  const lockIn = (id) => within(row(id)).queryByRole('button', { name: /locked/ });

  it('keep the accent that was used last while Retro is on, and lead to the style', async () => {
    useSettingsStore.setState({ accent: 'Mint', cardStyle: 'retro' });
    render(<Settings initialTab="appearance" onClose={() => {}} />);
    await waitFor(() => expect(row('accent')).toBeTruthy());
    const mint = row('accent').querySelector('[aria-label="Mint"]');
    expect(mint).toHaveAttribute('aria-checked', 'true');
    expect(mint.closest('[inert]')).toBeTruthy();
    // Retro may still have any background.
    expect(lockIn('background')).toBeNull();

    const user = userEvent.setup();
    await user.click(lockIn('accent'));
    await waitFor(() => expect(document.activeElement).toBe(row('widget-style')));
    expect(useSettingsStore.getState().accent).toBe('Mint');
  });

  it('open again with the style that asked for them', async () => {
    useSettingsStore.setState({ cardStyle: 'solid' });
    render(<Settings initialTab="appearance" onClose={() => {}} />);
    await waitFor(() => expect(lockIn('background')).toBeTruthy());
    expect(lockIn('background-focus')).toBeTruthy();
    useSettingsStore.getState().setCardStyle('paper');
    await waitFor(() => expect(lockIn('background')).toBeNull());
    expect(lockIn('accent')).toBeNull();
  });

  it('go to a setting on another tab', async () => {
    useSettingsStore.setState({ cardStyle: 'solid' });
    render(<Settings initialTab="focusMode" onClose={() => {}} />);
    await waitFor(() => expect(row('focus-background')).toBeTruthy());
    await userEvent.setup().click(lockIn('focus-background'));
    await waitFor(() => expect(document.activeElement).toBe(row('widget-style')));
  });

  it('cover a whole group with one lock', async () => {
    useSettingsStore.setState({ notificationsEnabled: false });
    render(<Settings initialTab="notifications" onClose={() => {}} />);
    await waitFor(() => expect(row('alert-events')).toBeTruthy());
    expect(screen.getAllByRole('button', { name: /locked/ })).toHaveLength(1);
    expect(row('alert-events').closest('[inert]')).toBeTruthy();
  });
});
