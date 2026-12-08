/**
 * restoreInstance: the store half of "Undo remove" in arrange mode.
 * The instance comes back at its old index, with its settings intact (remove
 * never deletes them), and restoring twice never duplicates it.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useWidgetInstancesStore } from '../../../app/store/useWidgetInstancesStore';

const reset = (instances, widgetSettings = {}) =>
  useWidgetInstancesStore.setState({ instances, widgetSettings });

describe('useWidgetInstancesStore.restoreInstance', () => {
  beforeEach(() => {
    localStorage.clear();
    reset([
      { id: 'clock', type: 'clock' },
      { id: 'notes', type: 'notes' },
      { id: 'tasks', type: 'tasks' },
    ]);
  });

  it('puts the instance back at its old position', () => {
    const { removeInstance, restoreInstance } = useWidgetInstancesStore.getState();
    const notes = useWidgetInstancesStore.getState().instances[1];
    removeInstance('notes');
    expect(useWidgetInstancesStore.getState().instances.map((i) => i.id)).toEqual(['clock', 'tasks']);
    restoreInstance(notes, 1);
    expect(useWidgetInstancesStore.getState().instances.map((i) => i.id)).toEqual(['clock', 'notes', 'tasks']);
  });

  it('keeps the widget settings through remove + restore', () => {
    reset(
      [{ id: 'notes', type: 'notes' }],
      { notes: { fontSize: 14 } },
    );
    const { removeInstance, restoreInstance } = useWidgetInstancesStore.getState();
    removeInstance('notes');
    expect(useWidgetInstancesStore.getState().widgetSettings.notes).toEqual({ fontSize: 14 });
    restoreInstance({ id: 'notes', type: 'notes' }, 0);
    expect(useWidgetInstancesStore.getState().widgetSettings.notes).toEqual({ fontSize: 14 });
  });

  it('is a no-op when the id is already present (double Undo)', () => {
    const { restoreInstance } = useWidgetInstancesStore.getState();
    restoreInstance({ id: 'clock', type: 'clock' }, 0);
    expect(useWidgetInstancesStore.getState().instances).toHaveLength(3);
  });

  it('clamps an out-of-range index and ignores a missing instance', () => {
    const { removeInstance, restoreInstance } = useWidgetInstancesStore.getState();
    removeInstance('clock');
    restoreInstance({ id: 'clock', type: 'clock' }, 99);
    expect(useWidgetInstancesStore.getState().instances.at(-1).id).toBe('clock');
    restoreInstance(undefined, 0);
    expect(useWidgetInstancesStore.getState().instances).toHaveLength(3);
  });
});
