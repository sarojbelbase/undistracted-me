import { describe, it, expect } from 'vitest';
import { useSettingsStore } from '../../../app/store/useSettingsStore.js';
import { useUIStore } from '../../../app/store/useUIStore.js';

describe('layoutArrange setting', () => {
  it('defaults to free placement', () => {
    expect(useSettingsStore.getState().layoutArrange).toBe('free');
  });
  it('accepts compact and falls back to free for anything else', () => {
    useSettingsStore.getState().setLayoutArrange('compact');
    expect(useSettingsStore.getState().layoutArrange).toBe('compact');
    useSettingsStore.getState().setLayoutArrange('nonsense');
    expect(useSettingsStore.getState().layoutArrange).toBe('free');
  });
});

describe('layout clean-up request', () => {
  it('bumps a counter each time so the grid can react', () => {
    const before = useUIStore.getState().layoutCleanupRequest;
    useUIStore.getState().requestLayoutCleanup();
    expect(useUIStore.getState().layoutCleanupRequest).toBe(before + 1);
  });
});
