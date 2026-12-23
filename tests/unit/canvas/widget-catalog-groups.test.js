/**
 * Catalogue taxonomy (app/widgets/catalog/groups.js) and the preview sketches.
 * These keep the dialog honest as widgets are added: a new widget must land in a
 * group, groups must stay small enough to scan, and every widget should have its
 * own sketch rather than the generic fallback.
 */
import { describe, it, expect } from 'vitest';
import { CATALOG_GROUPS, groupIdOf, bucketWidgets, matchesQuery } from '../../../app/widgets/catalog/groups.js';
import { PREVIEWED_TYPES } from '../../../app/widgets/catalog/WidgetPreview.jsx';
import { WIDGET_REGISTRY } from '../../../app/widgets/index.js';

describe('catalogue groups', () => {
  it('every registry widget lands in exactly one group', () => {
    const listed = CATALOG_GROUPS.flatMap((g) => g.types);
    expect(new Set(listed).size).toBe(listed.length); // none listed twice
    WIDGET_REGISTRY.forEach((w) => {
      expect(CATALOG_GROUPS.some((g) => g.id === groupIdOf(w))).toBe(true);
    });
  });

  it('lists no widget that does not exist', () => {
    const types = new Set(WIDGET_REGISTRY.map((w) => w.type));
    CATALOG_GROUPS.flatMap((g) => g.types).forEach((t) => expect(types.has(t)).toBe(true));
  });

  it('keeps every group scannable: 2 to 5 widgets', () => {
    bucketWidgets(WIDGET_REGISTRY).forEach(({ widgets }) => {
      expect(widgets.length).toBeGreaterThanOrEqual(2);
      expect(widgets.length).toBeLessThanOrEqual(5);
    });
  });

  it('places a future widget by its legacy category instead of dropping it', () => {
    expect(groupIdOf({ type: 'brandNew', category: 'planning' })).toBe('plan');
    expect(groupIdOf({ type: 'brandNew', category: 'nonsense' })).toBe('links');
    const all = bucketWidgets([...WIDGET_REGISTRY, { type: 'brandNew', category: 'time', title: 'X' }]);
    expect(all.flatMap((b) => b.widgets).map((w) => w.type)).toContain('brandNew');
  });

  it('orders widgets inside a group as the table lists them', () => {
    const time = bucketWidgets(WIDGET_REGISTRY).find((b) => b.group.id === 'time');
    expect(time.widgets.map((w) => w.type)).toEqual(['clock', 'dateToday', 'calendar', 'progress']);
  });

  it('search matches title, card line, keywords and group name, ignoring case', () => {
    const clock = WIDGET_REGISTRY.find((w) => w.type === 'clock');
    expect(matchesQuery(clock, 'CLOCK')).toBe(true);
    expect(matchesQuery(clock, 'time zones')).toBe(true); // keywords
    expect(matchesQuery(clock, 'time & date')).toBe(true); // group
    expect(matchesQuery(clock, 'zzz')).toBe(false);
    expect(matchesQuery(clock, '   ')).toBe(true);
  });

  it('search matches from the start of a word, and takes punctuation as typed', () => {
    const found = (q) => WIDGET_REGISTRY.filter((w) => matchesQuery(w, q)).map((w) => w.type);
    expect(found('news')).toEqual(['rss']); // not "What renews next"
    expect(found('ews')).toEqual([]);
    expect(found('(')).toEqual([]);
  });
});

describe('widget previews', () => {
  it('every registry widget has its own sketch', () => {
    const missing = WIDGET_REGISTRY.map((w) => w.type).filter((t) => !PREVIEWED_TYPES.includes(t));
    expect(missing).toEqual([]);
  });
});
