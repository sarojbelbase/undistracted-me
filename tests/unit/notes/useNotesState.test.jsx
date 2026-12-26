/** Typing is saved even when the tab or the widget goes away right after. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useNotesState } from '../../../app/hooks/useNotesState';
import { useWidgetInstancesStore } from '../../../app/store/useWidgetInstancesStore';

const stored = () => useWidgetInstancesStore.getState().widgetSettings.notes?.notes;
const type = (result, text) => act(() => result.current.handleWidgetTextChange({ target: { value: text } }));
const seeded = [{ id: 'n1', text: 'Plan', updatedAt: 1 }, { id: 'n2', text: 'Ideas', updatedAt: 1 }];

/** Another tab or sync writes the notes to localStorage (no store write here). */
const writeStorageNotes = (notes, idx = 0) => {
  localStorage.setItem(
    'widget_instances',
    JSON.stringify({ state: { instances: [], widgetSettings: { notes: { notes, idx } } }, version: 0 }),
  );
};
const changed = () => act(() => { window.dispatchEvent(new Event('um:notes_changed')); });

beforeEach(() => {
  vi.useFakeTimers();
  useWidgetInstancesStore.setState({ widgetSettings: { notes: { notes: seeded, idx: 0 } } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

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

  it('saves pending text at once on um:flush, before the debounce ends', () => {
    const { result } = renderHook(() => useNotesState('notes'));
    type(result, 'before a sync round');
    act(() => { window.dispatchEvent(new Event('um:flush')); });
    expect(stored()[0].text).toBe('Plan\nbefore a sync round');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(stored()[0].text).toBe('Plan\nbefore a sync round');
  });

  it('does not bring back a note deleted while its text was still pending', () => {
    const { result } = renderHook(() => useNotesState('notes'));
    type(result, 'half a sentence');
    act(() => result.current.deleteNote());
    act(() => { vi.advanceTimersByTime(1000); });
    expect(stored().map((n) => n.id)).toEqual(['n2']);
  });
});

describe('useNotesState um:notes_changed', () => {
  it('shows notes changed in storage without writing them again', () => {
    const { result } = renderHook(() => useNotesState('notes'));
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const incoming = [{ id: 'n1', text: 'Plan', updatedAt: 1 }, { id: 'n3', text: 'New from sync', updatedAt: 2 }];
    writeStorageNotes(incoming);
    changed();
    expect(result.current.localNotes.map((n) => n.id)).toEqual(['n1', 'n3']);
    expect(setItem.mock.calls.filter(([key]) => key === 'widget_instances')).toHaveLength(0);
  });

  it('does nothing when the notes shown are already the stored ones', () => {
    const { result } = renderHook(() => useNotesState('notes'));
    const before = result.current.localNotes;
    changed();
    expect(result.current.localNotes).toBe(before);
    expect(result.current.clearNonce).toBe(0);
  });

  it('keeps the open note selected by its id when the list changes', () => {
    const { result } = renderHook(() => useNotesState('notes'));
    act(() => result.current.jumpTo(1)); // open "Ideas"
    writeStorageNotes([{ id: 'x', text: 'Other', updatedAt: 1 }, ...seeded]);
    changed();
    expect(result.current.localNote.id).toBe('n2');
    expect(result.current.localIdx).toBe(2);
  });

  it('bumps clearNonce only when the open note text changed', () => {
    const { result } = renderHook(() => useNotesState('notes'));
    // A different note changes: no remount of the open editor.
    writeStorageNotes([{ id: 'n1', text: 'Plan', updatedAt: 1 }, { id: 'n2', text: 'Ideas changed elsewhere', updatedAt: 3 }]);
    changed();
    expect(result.current.clearNonce).toBe(0);
    // The open note changes: remount so the editor shows it.
    writeStorageNotes([{ id: 'n1', text: 'Plan, edited elsewhere', updatedAt: 4 }, { id: 'n2', text: 'Ideas changed elsewhere', updatedAt: 3 }]);
    changed();
    expect(result.current.clearNonce).toBe(1);
    expect(result.current.localNote.text).toBe('Plan, edited elsewhere');
  });

  it('leaves unsaved typing alone', () => {
    const { result } = renderHook(() => useNotesState('notes'));
    type(result, 'still typing');
    writeStorageNotes([{ id: 'n1', text: 'From sync', updatedAt: 9 }, seeded[1]]);
    changed();
    expect(result.current.localNote.text).toBe('Plan\nstill typing');
  });

  it('typing never removes a note that came in meanwhile', () => {
    const { result } = renderHook(() => useNotesState('notes'));
    type(result, 'still typing');
    writeStorageNotes([...seeded, { id: 'n3', text: 'From my phone', updatedAt: 9 }]);
    changed();
    type(result, 'still typing more');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(stored().map((n) => n.text)).toEqual(['Plan\nstill typing more', 'Ideas', 'From my phone']);
  });

  it('keeps both texts when the note you type in changed elsewhere', () => {
    const { result } = renderHook(() => useNotesState('notes'));
    type(result, 'mine');
    writeStorageNotes([{ id: 'n1', text: 'Theirs', updatedAt: 9 }]);
    changed();
    changed();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(stored().map((n) => n.text)).toEqual(['Plan\nmine', 'Theirs']); // n2 was removed there
    expect(new Set(stored().map((n) => n.id)).size).toBe(2);
  });
});

describe('useNotesState with a saved place past the end', () => {
  // Another tab or sync removed notes while idx stayed where it was.
  it.each([[4, 1], [-1, 0], ['x', 0]])('opens a note that is there when idx is %s', (idx, at) => {
    useWidgetInstancesStore.setState({ widgetSettings: { notes: { notes: seeded, idx } } });
    const { result, unmount } = renderHook(() => useNotesState('notes'));
    expect(result.current.localIdx).toBe(at);
    type(result, 'more');
    unmount();
    expect(stored()).toHaveLength(2);
    expect(stored()[at].text).toContain('more');
  });
});
