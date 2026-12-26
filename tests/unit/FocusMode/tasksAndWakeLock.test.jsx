/** Focus Mode asks for tasks only when they are shown, and takes the screen lock again. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, renderHook, act, cleanup } from '@testing-library/react';
import React from 'react';
import { FocusMode } from '../../../app/components/FocusMode';
import { useWakeLock } from '../../../app/components/FocusMode/hooks';
import { useSettingsStore } from '../../../app/store/useSettingsStore';
import { useGoogleAccountStore } from '../../../app/store/useGoogleAccountStore';
import { fetchGoogleTasks } from '../../../app/utilities/googleTasks';
import { getGoogleUserProfile } from '../../../app/utilities/googleAuth';

vi.mock('../../../app/utilities/googleTasks', () => ({ fetchGoogleTasks: vi.fn(async () => []) }));
vi.mock('../../../app/utilities/googleAuth', async (importOriginal) => ({
  ...(await importOriginal()),
  isGoogleAuthAvailable: () => true,
  getGoogleUserProfile: vi.fn(async () => null),
}));
vi.mock('../../../app/components/FocusMode/zones/TopZone', () => ({ TopZone: () => null }));
vi.mock('../../../app/components/FocusMode/zones/CenterZone', () => ({ CenterZone: () => null }));
vi.mock('../../../app/components/FocusMode/zones/BottomZone', () => ({ BottomZone: () => null }));
vi.mock('../../../app/components/FocusMode/zones/LeftZone', () => ({ LeftZone: () => null }));
vi.mock('../../../app/components/FocusMode/zones/RightZone', () => ({ RightZone: () => null }));
vi.mock('../../../app/components/FocusMode/zones/BottomRightZone', () => ({ BottomRightZone: () => null }));

beforeEach(() => {
  vi.clearAllMocks();
  useGoogleAccountStore.setState({ connected: true });
});

afterEach(() => {
  cleanup();
  delete navigator.wakeLock;
});

/** Long enough for the lazy import and the request behind it. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

describe('Focus Mode tasks', () => {
  it('asks Google for nothing with the tasks panel off', async () => {
    useSettingsStore.setState({ focusTasks: false });
    render(<FocusMode onExit={() => {}} />);
    await settle();

    expect(fetchGoogleTasks).not.toHaveBeenCalled();
  });

  it('loads them when the panel is turned on, and no profile with them', async () => {
    useSettingsStore.setState({ focusTasks: false });
    render(<FocusMode onExit={() => {}} />);
    act(() => useSettingsStore.setState({ focusTasks: true }));
    await settle();

    expect(fetchGoogleTasks).toHaveBeenCalledTimes(1);
    expect(getGoogleUserProfile).not.toHaveBeenCalled();
  });
});

describe('useWakeLock', () => {
  it('asks again after the browser took the lock back', async () => {
    const locks = [];
    const request = vi.fn(async () => {
      const lock = Object.assign(new EventTarget(), { release: vi.fn(async () => {}) });
      locks.push(lock);
      return lock;
    });
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });

    renderHook(() => useWakeLock(true));
    await settle();
    locks[0].dispatchEvent(new Event('release')); // the tab was hidden
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();

    expect(request).toHaveBeenCalledTimes(2);
  });
});
