/** Typing is saved even when the tab or the widget goes away right after. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useNotesState } from '../../../app/hooks/useNotesState';
import { useWidgetInstancesStore } from '../../../app/store/useWidgetInstancesStore';

vi.mock('../../../app/utilities/notesSync', () => ({
  default: { onNoteChanged: vi.fn(), onNoteDeleted: vi.fn(), readLocalNotes: vi.fn() },
  NOTES_SYNC_EVENT: 'notes-synced',
}));

const stored = () => useWidgetInstancesStore.getState().widgetSettings.notes?.notes;
const type = (result, text) => act(() => result.current.handleWidgetTextChange({ target: { value: text } }));
const seeded = [{ id: 'n1', text: 'Plan', updatedAt: 1 }, { id: 'n2', text: 'Ideas', updatedAt: 1 }];

beforeEach(() => {
  vi.useFakeTimers();
  useWidgetInstancesStore.setState({ widgetSettings: { notes: { notes: seeded, idx: 0 } } });
});

afterEach(() => vi.useRealTimers());

describe('useNotesState saving', () => {
  it('writes nothing on mount when there was nothing to migrate', () => {
    const before = useWidgetInstancesStore.getState().widgetSettings;
    renderHook(() => useNotesState('notes'));
    expect(useWidgetInstancesStore.getState().widgetSettings).toBe(before);
  });

  it('saves pending text when the widget goes away', () => {
    const { result, unmount } = renderHook(() => useNotesState('notes'));
    type(result, 'typed just now');
    unmount();
    expect(stored()[0].text).toBe('Plan\ntyped just now');
  });

  it('saves pending text when the tab closes', () => {
    const { result } = renderHook(() => useNotesState('notes'));
    type(result, 'last words');
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    expect(stored()[0].text).toBe('Plan\nlast words');
  });

  it('does not bring back a note deleted while its text was still pending', () => {
    const { result } = renderHook(() => useNotesState('notes'));
    type(result, 'half a sentence');
    act(() => result.current.deleteNote());
    act(() => { vi.advanceTimersByTime(1000); });
    expect(stored().map((n) => n.id)).toEqual(['n2']);
  });
});
