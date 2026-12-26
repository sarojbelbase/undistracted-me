/** A pin changed in another tab or by sync shows without a reload. */
import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { initBridge } from '../../../app/sync/bridge';
import { useCountdownPin } from '../../../app/widgets/countdown/useCountdownPin';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys';

describe('sync bridge', () => {
  it('tells the pinned countdown of a pin written elsewhere', () => {
    initBridge();
    const { result } = renderHook(() => useCountdownPin('countdown'));
    expect(result.current.pinned).toBeNull();
    const key = STORAGE_KEYS.countdownPinned('countdown');
    localStorage.setItem(key, JSON.stringify({ type: 'custom', id: 'a' }));
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key })); });
    expect(result.current.pinned).toEqual({ type: 'custom', id: 'a' });
  });
});
