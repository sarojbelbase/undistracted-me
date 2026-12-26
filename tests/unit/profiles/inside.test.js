/** What a profile card in Settings says: read from its own storage. */
import { beforeEach, describe as group, expect, it } from 'vitest';
import { describe, readInside } from '../../../app/components/profiles/inside';
import { profiles as words } from '../../../app/components/settings/copy/profiles';
import { parkedKey } from '../../../app/profiles/keys';

const stored = (values) => (key) => (key in values ? JSON.stringify(values[key]) : null);
const instances = (...types) => types.map((type) => ({ id: type, type }));

group('describe', () => {
  it('counts the widgets, notes and Pocket of a profile', () => {
    const inside = describe(stored({
      widget_instances: {
        state: {
          instances: instances('clock', 'notes'),
          widgetSettings: { notes: { notes: [{ text: 'Milk' }, { text: '  ' }, { text: 'Bread' }] } },
        },
      },
      um_sync_at: 1700000000000,
    }), [{ id: 'a' }, { id: 'b', deletedAt: 5 }]);

    expect(inside).toEqual({ widgets: 2, notes: 2, pocket: 1, syncedAt: 1700000000000 });
  });

  it('counts the widgets a new profile starts with when nothing is stored yet', () => {
    const inside = describe(() => null, undefined);
    expect(inside.widgets).toBeGreaterThan(0);
    expect(inside).toMatchObject({ notes: 0, pocket: 0, syncedAt: null });
  });

  it('survives broken storage and widgets that no longer exist', () => {
    expect(describe(() => '{broken', null).widgets).toBeGreaterThan(0);
    const inside = describe(stored({ widget_instances: { state: { instances: instances('clock', 'gone') } } }), null);
    expect(inside.widgets).toBe(1);
  });
});

group('readInside', () => {
  let disk;
  beforeEach(() => {
    localStorage.clear();
    disk = {};
    globalThis.chrome = {
      storage: { local: { get: async (keys) => Object.fromEntries([keys].flat().filter((k) => k in disk).map((k) => [k, disk[k]])) } },
    };
  });

  it('takes the profile in use from live storage and the others from their parked copy', async () => {
    localStorage.setItem('widget_instances', JSON.stringify({ state: { instances: instances('clock') } }));
    disk['pocket:items'] = [{ id: 'live' }];
    disk[parkedKey('w')] = {
      v: 1,
      at: 1,
      ls: { widget_instances: JSON.stringify({ state: { instances: instances('tasks', 'notes', 'stock') } }) },
      cl: { 'pocket:items': [{ id: 'x' }, { id: 'y' }] },
    };
    const inside = await readInside([{ id: 'home' }, { id: 'w' }, { id: 'new' }], 'home');
    expect(inside.home).toMatchObject({ widgets: 1, pocket: 1 });
    expect(inside.w).toMatchObject({ widgets: 3, pocket: 2 });
    expect(inside.new.widgets).toBeGreaterThan(0);
  });
});

group('the line on the card', () => {
  it('names only what is there', () => {
    expect(words.text.inside({ widgets: 1, notes: 0, pocket: 0 })).toBe('1 widget');
    expect(words.text.inside({ widgets: 7, notes: 1, pocket: 12 })).toBe('7 widgets, 1 note, 12 in Pocket');
  });
});
