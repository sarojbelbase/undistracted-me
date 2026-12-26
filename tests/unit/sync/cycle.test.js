import { beforeEach, describe, expect, it } from 'vitest';
import { cleanRegistry } from '../../../app/profiles/registry';
import { device, fakeDrive, visible } from './helpers';

const T0 = Date.UTC(2026, 11, 1);
let clock;
let drive;
beforeEach(() => {
  clock = { now: T0 };
  drive = fakeDrive();
  drive.clock = () => clock.now;
});
const later = (ms = 1000) => { clock.now += ms; };
const settle = async (...all) => {
  for (let i = 0; i < 3; i++) for (const d of all) { later(); await d.sync(); }
};
const texts = (d) => d.notes().map((n) => n.text).sort();

describe('everyday use', () => {
  it('brings a change to the other device', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.setSetting('accent', 'Mint');
    await settle(a, b);
    expect(b.setting('accent')).toBe('Mint');
    b.setSetting('accent', 'Rose');
    await settle(b, a);
    expect(a.setting('accent')).toBe('Rose');
  });

  it('merges two settings changed at the same time', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.setSetting('accent', 'Mint');
    await settle(a, b);
    a.setSetting('clockFormat', '12h');
    b.setSetting('mode', 'dark');
    await settle(a, b);
    for (const d of [a, b]) {
      expect([d.setting('accent'), d.setting('clockFormat'), d.setting('mode')]).toEqual(['Mint', '12h', 'dark']);
    }
  });

  it('goes quiet when nothing changes', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.setSetting('accent', 'Mint');
    a.ls.local_tasks = JSON.stringify([{ id: 1, title: 'x' }]);
    a.write('n1', 'hello');
    await settle(a, b);
    const { writes, reads } = drive;
    await settle(a, b);
    expect([drive.writes, drive.reads]).toEqual([writes, reads]);
  });

  it('sends only the part that changed', async () => {
    const a = device(drive, clock);
    a.setSetting('accent', 'Mint');
    a.write('n1', 'hello');
    await settle(a);
    const { writes } = drive;
    a.setSetting('accent', 'Rose');
    await settle(a);
    expect(drive.writes - writes).toBe(1);
  });

  it('removes on both sides, and keeps it removed', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.ls.local_tasks = JSON.stringify([{ id: 1, title: 'x' }, { id: 2, title: 'y' }]);
    await settle(a, b);
    b.ls.local_tasks = JSON.stringify([{ id: 2, title: 'y' }]);
    await settle(b, a, b);
    expect(a.json('local_tasks').map((t) => t.id)).toEqual([2]);
  });

  it('keeps the order things were put in', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.ls.local_tasks = JSON.stringify([{ id: 3 }, { id: 1 }, { id: 2 }]);
    await settle(a, b);
    expect(b.json('local_tasks').map((t) => t.id)).toEqual([3, 1, 2]);
  });

  it('leaves Google events and blank notes alone', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.ls.widget_events = JSON.stringify([{ id: 'g', source: 'gcal' }, { id: 'mine' }]);
    a.write('blank', '');
    await settle(a, b);
    expect(b.json('widget_events')).toEqual([{ id: 'mine' }]);
    expect(b.notes()).toEqual([]);
    expect(a.json('widget_events').map((e) => e.id).sort()).toEqual(['g', 'mine']);
  });

  it('carries the profile name', async () => {
    const look = { name: 'Personal', color: 'Rose', icon: 'lotus' };
    const a = device(drive, clock, { profile: { name: 'Work', color: 'Mint', icon: 'briefcase' } });
    const b = device(drive, clock, { profile: look });
    await settle(a, b);
    expect(b.profile.name).toBe('Work');
  });

  it('settles on Personal when the account still says Lotus', async () => {
    const old = device(drive, clock, { profile: { name: 'Lotus', color: 'Rose', icon: 'lotus' } });
    await settle(old);
    // This browser reads every stored name through the registry.
    const b = device(drive, clock);
    let stored;
    Object.defineProperty(b, 'profile', {
      get: () => stored,
      set: (next) => {
        const { name, color, icon } = cleanRegistry({ items: [{ id: 'home', ...next }] }).items[0];
        stored = { name, color, icon };
      },
    });
    b.profile = { name: 'Lotus', color: 'Rose', icon: 'lotus' };
    await settle(b, old);
    expect([b.profile.name, old.profile.name]).toEqual(['Personal', 'Personal']);
    const { writes } = drive;
    await settle(b, old);
    expect(drive.writes).toBe(writes);
  });
});

describe('notes written on two devices at once', () => {
  it('keeps both texts', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.write('n1', 'base');
    await settle(a, b);
    a.write('n1', 'from a');
    later();
    b.write('n1', 'from b');
    await settle(a, b);
    expect(texts(a)).toEqual(['from a', 'from b']);
    expect(texts(b)).toEqual(texts(a));
  });

  it('makes no copy when one text continues the other', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.write('n1', 'base');
    await settle(a, b);
    a.write('n1', 'base and more');
    later();
    await settle(a, b);
    b.write('n1', 'base and more still');
    await settle(b, a);
    expect(texts(a)).toEqual(['base and more still']);
  });

  it('an edit beats a removal', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.write('n1', 'one');
    a.write('n2', 'two');
    await settle(a, b);
    a.write('n1', 'one, edited');
    later();
    b.setNotes(b.notes().filter((n) => n.id !== 'n1'));
    await settle(b, a);
    expect(texts(b)).toEqual(['one, edited', 'two']);
    expect(texts(a)).toEqual(texts(b));
  });

  it('a removed copy stays removed', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.write('n1', 'base');
    await settle(a, b);
    a.write('n1', 'from a');
    b.write('n1', 'from b');
    await settle(a, b);
    a.setNotes(a.notes().filter((n) => n.text !== a.notes()[1].text));
    await settle(a, b, a);
    expect(b.notes()).toHaveLength(1);
  });
});

describe('the first sync', () => {
  const seeded = () => {
    const a = device(drive, clock);
    a.setSetting('accent', 'Mint');
    a.ls.widget_instances = JSON.stringify({ state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: { clock: { format: '12h' } } } });
    a.ls.local_tasks = JSON.stringify([{ id: 1, title: 'cloud' }]);
    return a;
  };

  it('does not rename the account to a name we only guessed', async () => {
    const look = (name) => ({ name, color: 'Rose', icon: 'person' });
    const a = device(drive, clock, { profile: look('Day job') });
    await settle(a);
    const b = device(drive, clock, { profile: look('Work') });
    b.guessed = true;
    await settle(b, a, b);
    expect([a.profile.name, b.profile.name]).toEqual(['Day job', 'Day job']);
  });

  it('takes over the setup and adds what was here', async () => {
    const a = seeded();
    await settle(a);
    const b = device(drive, clock);
    b.setSetting('accent', 'Rose');
    b.setSetting('mode', 'dark');
    b.setSetting('strictBlocking', true);
    b.ls.widget_instances = JSON.stringify({ state: { instances: [{ id: 'stock', type: 'stock' }, { id: 'notes', type: 'notes' }], widgetSettings: { notes: { notes: [{ id: 'n', text: 'keep me' }] } } } });
    b.ls.local_tasks = JSON.stringify([{ id: 2, title: 'here' }]);
    await settle(b, a, b);

    expect(b.setting('accent')).toBe('Mint');
    expect(b.setting('mode')).toBe('light'); // the account never left the default
    expect(b.setting('strictBlocking')).toBe(true);
    expect(b.json('widget_instances').state.instances.map((i) => i.id)).toEqual(['clock', 'notes']);
    expect(b.json('local_tasks').map((t) => t.id).sort()).toEqual([1, 2]);
    expect(texts(b)).toEqual(['keep me']);
    expect(visible(a)).toMatchObject({ tasks: visible(b).tasks, notes: visible(b).notes, instances: visible(b).instances });
    expect(b.points[0].reason).toBe('join');
    expect(b.points[0].snapshot.ls.undistracted_settings).toContain('Rose');
    expect(a.setting('accent')).toBe('Mint');
  });

  it('brings over the old sync files, the same on every device', async () => {
    const put = (name, body) => drive.port.create(name, JSON.stringify(body));
    await put('undistracted-me-sync-v4-manifest.json', { v: 4 });
    await put('undistracted-me-sync-v4-settings.json', { keys: { undistracted_settings: { t: 5, v: { fields: { accent: { v: 'Mint', t: T0 - 50 }, focusPanels: { v: { stock: false }, t: T0 - 40 } }, version: 4 } } } });
    await put('undistracted-me-sync-v4-data.json', { keys: { widget_events: { t: 5, v: { items: { 7: { v: { id: 7, title: 'old' }, t: T0 - 9 } }, deleted: { 8: T0 - 8 } } } } });
    await put('undistracted-me-note-abc.json', { v: 1, id: 'abc', title: 'Title', body: 'Body', updatedAt: T0 - 99 });
    const [a, b] = [device(drive, clock), device(drive, clock)];
    await settle(a, b);
    for (const d of [a, b]) {
      expect(d.setting('accent')).toBe('Mint');
      expect(d.setting('focusPanels').stock).toBe(false);
      expect(d.json('widget_events')).toEqual([{ id: 7, title: 'old' }]);
      expect(d.notes()[0].text).toContain('Body');
    }
  });

  it('sends what a device had not synced yet with the old version', async () => {
    const put = (name, body) => drive.port.create(name, JSON.stringify(body));
    const fields = { accent: { v: 'Mint', t: T0 - 50 }, mode: { v: 'light', t: T0 - 50 } };
    await put('undistracted-me-sync-v4-settings.json', { keys: { undistracted_settings: { t: 5, v: { fields: { ...fields, mode: { v: 'dark', t: T0 - 10 } } } } } });
    const a = device(drive, clock, { ls: { sync_merge_meta: JSON.stringify({ undistracted_settings: { fields: { items: fields } } }) } });
    a.setSetting('accent', 'Rose'); // changed here since
    a.setSetting('mode', 'light');
    const b = device(drive, clock);
    await settle(a, b);
    expect([a.setting('accent'), a.setting('mode')]).toEqual(['Rose', 'dark']);
    expect([b.setting('accent'), b.setting('mode')]).toEqual(['Rose', 'dark']);
  });
});

describe('when things go wrong', () => {
  it('never takes a wiped or broken store for a removal', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.setSetting('accent', 'Mint');
    a.ls.local_tasks = JSON.stringify([{ id: 1 }]);
    a.write('n1', 'hello');
    await settle(a, b);
    b.ls = { local_tasks: '{"broken' };
    await settle(b, a, b);
    expect(a.json('local_tasks')).toEqual([{ id: 1 }]);
    expect(b.json('local_tasks')).toEqual([{ id: 1 }]);
    expect(texts(b)).toEqual(['hello']);
    expect(b.setting('accent')).toBe('Mint');
  });

  it('a newer app version is left alone', async () => {
    const a = device(drive, clock);
    a.setSetting('accent', 'Mint');
    await drive.port.create('um5.zz.setup.json', JSON.stringify({ v: 2, regs: {} }));
    expect(await a.sync()).toMatchObject({ newer: true, sent: false });
  });

  it('keeps an edit made while the round is running', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.setSetting('accent', 'Mint');
    await settle(a, b);
    a.setSetting('mode', 'dark');
    await settle(a);
    b.beforeRead = () => { b.beforeRead = null; b.setSetting('clockFormat', '12h'); };
    await settle(b, a);
    expect([a.setting('clockFormat'), b.setting('mode')]).toEqual(['12h', 'dark']);
  });

  it('a slow clock does not lose edits', async () => {
    const [a, b] = [device(drive, clock), device(drive, clock)];
    a.setSetting('accent', 'Mint');
    await settle(a, b);
    b.skew = -5 * 24 * 60 * 60 * 1000;
    b.setSetting('accent', 'Rose');
    await settle(b, a);
    expect(a.setting('accent')).toBe('Rose');
  });

  it('a copied browser gets its own files', async () => {
    const a = device(drive, clock);
    a.setSetting('accent', 'Mint');
    await settle(a);
    const twin = device(drive, clock, { ls: a.ls });
    twin.record = structuredClone(a.record);
    a.setSetting('mode', 'dark');
    twin.setSetting('clockFormat', '12h');
    await settle(a, twin);
    await settle(a, twin);
    expect(twin.record.device).not.toBe(a.record.device);
    expect(visible(a)).toEqual(visible(twin));
    expect(a.setting('clockFormat')).toBe('12h');
  });

  it('puts its files back when they are gone', async () => {
    const a = device(drive, clock);
    a.setSetting('accent', 'Mint');
    await settle(a);
    drive.files.clear();
    await settle(a);
    expect(drive.files.size).toBeGreaterThan(0);
    const b = device(drive, clock);
    await settle(b);
    expect(b.setting('accent')).toBe('Mint');
  });
});

describe('many devices, random edits, a bad connection', () => {
  /** Repeatable random numbers. */
  const random = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };

  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('ends the same everywhere (seed %i)', async (seed) => {
    const rnd = random(seed);
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const all = Array.from({ length: 4 }, () => device(drive, clock));
    all.forEach((d) => { d.skew = Math.floor((rnd() - 0.5) * 120_000); });
    const written = new Set();
    let n = 0;

    const edits = [
      (d) => d.setSetting(pick(['accent', 'mode', 'clockFormat']), pick(['x', 'y', 'z'])),
      (d) => d.setSetting('focusPanels', { ...d.setting('focusPanels'), [pick(['stock', 'event'])]: rnd() < 0.5 }),
      (d) => { const text = `text ${(n += 1)};`; written.add(text); d.write(pick(['n1', 'n2', 'n3']), text); },
      (d) => d.setNotes(d.notes().filter(() => rnd() < 0.8)),
      (d) => { d.ls.local_tasks = JSON.stringify([{ id: (n += 1) }, ...(d.json('local_tasks') ?? [])]); },
      (d) => { d.ls.local_tasks = JSON.stringify((d.json('local_tasks') ?? []).filter(() => rnd() < 0.7)); },
      (d) => { d.ls.local_tasks = JSON.stringify([...(d.json('local_tasks') ?? [])].reverse()); },
      (d) => { d.cl['pocket:items'] = [{ id: `p${(n += 1)}` }, ...(d.cl['pocket:items'] ?? [])]; },
      (d) => { d.ls.widget_grid_layouts = JSON.stringify({ lg: [{ i: 'a', x: Math.floor(rnd() * 9), y: 0, w: 1, h: 1 }] }); },
    ];
    drive.fail = (what) => what !== 'list' && rnd() < 0.15;
    for (let step = 0; step < 120; step++) {
      later(Math.floor(rnd() * 5000));
      const d = pick(all);
      if (rnd() < 0.6) pick(edits)(d);
      else await d.sync().catch(() => {});
    }
    drive.fail = () => false;
    await settle(...all);
    await settle(...all);

    const [first, ...rest] = all.map(visible);
    for (const other of rest) expect(other).toEqual(first);
    const { writes } = drive;
    await settle(...all);
    expect(drive.writes).toBe(writes);
  });
});
