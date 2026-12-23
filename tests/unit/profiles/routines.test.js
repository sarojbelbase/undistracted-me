/**
 * Tests for the Routines pure module (Phase 1): `normalizeRoutine`,
 * `normalizeRoutines` and `isRoutineScheduleDue` in app/profiles/routines.js.
 */
import { describe, it, expect } from 'vitest';
import {
  normalizeRoutine,
  normalizeRoutines,
  isRoutineScheduleDue,
  isRoutineLocationDue,
  isRoutineBatteryDue,
  isAppTriggerMatch,
  reduceRoutinesForSw,
  SW_ROUTINE_ACTION_TYPES,
  ROUTINE_TRIGGER_TYPES,
} from '../../../app/profiles/routines.js';

const valid = {
  id: 'rout_1',
  name: 'Work start',
  enabled: true,
  icon: 'star',
  color: 'Cocoa',
  trigger: { type: 'schedule', time: '09:00', days: [1, 2, 3] },
  actions: [
    { type: 'activateProfile', params: { profileId: 'prof_work' } },
    { type: 'notify', params: { title: 'Focus time' } },
  ],
};

describe('normalizeRoutine', () => {
  it('returns null for non-objects, arrays and missing ids', () => {
    expect(normalizeRoutine(null)).toBeNull();
    expect(normalizeRoutine(undefined)).toBeNull();
    expect(normalizeRoutine([])).toBeNull();
    expect(normalizeRoutine({ name: 'No id' })).toBeNull();
    expect(normalizeRoutine({ id: '  ' })).toBeNull();
  });

  it('preserves valid fields and defaults the rest', () => {
    const r = normalizeRoutine(valid);
    expect(r).toMatchObject({
      id: 'rout_1',
      name: 'Work start',
      enabled: true,
      icon: 'star',
      color: 'Cocoa',
      trigger: { type: 'schedule', time: '09:00', days: [1, 2, 3] },
    });
    expect(r.actions).toHaveLength(2);
  });

  it('drops the removed layout and widget actions from stored data', () => {
    const r = normalizeRoutine({
      id: 'r',
      actions: [{ type: 'applyLayout' }, { type: 'setWidgetVisibility' }, { type: 'notify' }],
    });
    expect(r.actions.map((a) => a.type)).toEqual(['notify']);
  });

  it('defaults name, icon, color and enabled when absent', () => {
    const r = normalizeRoutine({ id: 'rout_2', trigger: { type: 'manual' }, actions: [] });
    expect(r.name).toBe('Routine');
    expect(r.icon).toBe('star');
    expect(r.color).toBe('Cocoa');
    expect(r.enabled).toBe(true);
  });

  it('drops unknown action types and invalid action entries', () => {
    const r = normalizeRoutine({
      id: 'rout_3',
      actions: [
        { type: 'notify', params: { title: 'ok' } },
        { type: 'nope', params: {} },
        'garbage',
        null,
      ],
    });
    expect(r.actions).toEqual([{ type: 'notify', params: { title: 'ok' } }]);
  });

  it('normalizes an invalid trigger type back to manual and drops bad time/days', () => {
    const r = normalizeRoutine({
      id: 'rout_4',
      trigger: { type: 'bogus', time: '99:99', days: [0, 9, -1, 'x'] },
    });
    expect(r.trigger).toEqual({
      type: 'manual',
      time: null,
      days: [0],
      city: '',
      level: null,
      charging: undefined,
      url: '',
    });
  });

  it('keeps a location trigger city (trimmed) and a battery level/charging', () => {
    const loc = normalizeRoutine({
      id: 'rout_loc',
      trigger: { type: 'location', city: '  Kathmandu  ' },
    });
    expect(loc.trigger).toEqual({
      type: 'location',
      time: null,
      days: [],
      city: 'Kathmandu',
      level: null,
      charging: undefined,
      url: '',
    });

    const bat = normalizeRoutine({
      id: 'rout_bat',
      trigger: { type: 'battery', level: 25, charging: false },
    });
    expect(bat.trigger).toEqual({
      type: 'battery',
      time: null,
      days: [],
      city: '',
      level: 25,
      charging: false,
      url: '',
    });
  });

  it('drops an invalid battery level and non-boolean charging', () => {
    const r = normalizeRoutine({
      id: 'rout_bat2',
      trigger: { type: 'battery', level: 200, charging: 'yes' },
    });
    expect(r.trigger.level).toBeNull();
    expect(r.trigger.charging).toBeUndefined();
  });

  it('keeps an app trigger url (trimmed) and defaults it to empty otherwise', () => {
    const app = normalizeRoutine({
      id: 'rout_app',
      trigger: { type: 'app', url: '  github.com  ' },
    });
    expect(app.trigger).toEqual({
      type: 'app',
      time: null,
      days: [],
      city: '',
      level: null,
      charging: undefined,
      url: 'github.com',
    });

    const sched = normalizeRoutine({
      id: 'rout_sched',
      trigger: { type: 'schedule', time: '09:00', days: [1] },
    });
    expect(sched.trigger.url).toBe('');
  });

  it('never shares references with the input', () => {
    const r = normalizeRoutine(valid);
    expect(r.actions).not.toBe(valid.actions);
    expect(r.trigger).not.toBe(valid.trigger);
    expect(r.trigger.days).not.toBe(valid.trigger.days);
  });
});

describe('normalizeRoutine: trigger field boundaries', () => {
  it('accepts valid schedule times at the boundaries', () => {
    expect(normalizeRoutine({ id: 'r', trigger: { type: 'schedule', time: '00:00' } }).trigger.time).toBe('00:00');
    expect(normalizeRoutine({ id: 'r', trigger: { type: 'schedule', time: '23:59' } }).trigger.time).toBe('23:59');
    expect(normalizeRoutine({ id: 'r', trigger: { type: 'schedule', time: '9:00' } }).trigger.time).toBe('9:00');
  });

  it('rejects out-of-range and malformed times', () => {
    expect(normalizeRoutine({ id: 'r', trigger: { type: 'schedule', time: '24:00' } }).trigger.time).toBeNull();
    expect(normalizeRoutine({ id: 'r', trigger: { type: 'schedule', time: '09:60' } }).trigger.time).toBeNull();
    expect(normalizeRoutine({ id: 'r', trigger: { type: 'schedule', time: '9:5' } }).trigger.time).toBeNull();
    expect(normalizeRoutine({ id: 'r', trigger: { type: 'schedule', time: 900 } }).trigger.time).toBeNull();
    expect(normalizeRoutine({ id: 'r', trigger: { type: 'schedule', time: null } }).trigger.time).toBeNull();
  });

  it('filters days to integers in 0-6, dropping floats, strings and out-of-range', () => {
    const r = normalizeRoutine({
      id: 'r',
      trigger: { type: 'schedule', time: '09:00', days: [0, 1, 7, -1, 1.5, '2', 6] },
    });
    expect(r.trigger.days).toEqual([0, 1, 6]);
  });

  it('keeps a profile trigger type and neutralises every other field', () => {
    const r = normalizeRoutine({ id: 'r', trigger: { type: 'profile' } });
    expect(r.trigger).toEqual({
      type: 'profile', time: null, days: [], city: '', level: null, charging: undefined, url: '',
    });
  });

  it('coerces a non-string url and city to empty and a non-boolean charging to undefined', () => {
    const r = normalizeRoutine({
      id: 'r',
      trigger: { type: 'app', url: 123, city: 123, charging: 1, level: '25' },
    });
    expect(r.trigger.url).toBe('');
    expect(r.trigger.city).toBe('');
    expect(r.trigger.charging).toBeUndefined();
    expect(r.trigger.level).toBeNull();
  });

  it('preserves enabled=false and defaults an invalid colour to Cocoa', () => {
    const r = normalizeRoutine({ id: 'r', enabled: false, color: 'not-a-color' });
    expect(r.enabled).toBe(false);
    expect(r.color).toBe('Cocoa');
  });
});

describe('normalizeRoutines', () => {
  it('returns an empty array for non-array input', () => {
    expect(normalizeRoutines(null)).toEqual([]);
    expect(normalizeRoutines({})).toEqual([]);
  });

  it('drops invalid entries and duplicate ids (first wins)', () => {
    const out = normalizeRoutines([
      valid,
      { name: 'no id' },
      { ...valid, name: 'duplicate' },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].name).toBe('Work start');
  });
});

describe('isRoutineScheduleDue', () => {
  // Monday 2026-01-05 (getDay() === 1)
  const mondayAt = (hh, mm) => new Date(2026, 0, 5, hh, mm, 0, 0);

  it('is due when time and day both match', () => {
    const trigger = { type: 'schedule', time: '09:00', days: [1, 3] };
    expect(isRoutineScheduleDue(trigger, mondayAt(9, 0))).toBe(true);
  });

  it('is not due on a non-listed day', () => {
    const trigger = { type: 'schedule', time: '09:00', days: [2, 3] };
    expect(isRoutineScheduleDue(trigger, mondayAt(9, 0))).toBe(false);
  });

  it('is not due at a different time', () => {
    const trigger = { type: 'schedule', time: '09:00', days: [1] };
    expect(isRoutineScheduleDue(trigger, mondayAt(9, 1))).toBe(false);
  });

  it('is false for non-schedule triggers and malformed times', () => {
    expect(isRoutineScheduleDue({ type: 'manual' }, mondayAt(9, 0))).toBe(false);
    expect(isRoutineScheduleDue({ type: 'profile' }, mondayAt(9, 0))).toBe(false);
    expect(isRoutineScheduleDue({ type: 'schedule', time: null, days: [1] }, mondayAt(9, 0))).toBe(false);
    expect(isRoutineScheduleDue({ type: 'schedule', time: '99:00', days: [1] }, mondayAt(9, 0))).toBe(false);
  });

  it('is due at the midnight boundary', () => {
    const trigger = { type: 'schedule', time: '00:00', days: [1] };
    expect(isRoutineScheduleDue(trigger, mondayAt(0, 0))).toBe(true);
    expect(isRoutineScheduleDue(trigger, mondayAt(0, 1))).toBe(false);
  });

  it('is due at the 23:59 boundary', () => {
    const trigger = { type: 'schedule', time: '23:59', days: [1] };
    expect(isRoutineScheduleDue(trigger, mondayAt(23, 59))).toBe(true);
    expect(isRoutineScheduleDue(trigger, mondayAt(23, 58))).toBe(false);
  });

  it('is false for an empty or missing days list', () => {
    expect(isRoutineScheduleDue({ type: 'schedule', time: '09:00', days: [] }, mondayAt(9, 0))).toBe(false);
    expect(isRoutineScheduleDue({ type: 'schedule', time: '09:00' }, mondayAt(9, 0))).toBe(false);
  });

  it('exposes the six trigger types in display order', () => {
    expect(ROUTINE_TRIGGER_TYPES).toEqual(['manual', 'schedule', 'profile', 'location', 'battery', 'app']);
  });
});

describe('isRoutineLocationDue', () => {
  it('is due when the stored city matches, ignoring case and surrounding space', () => {
    const trigger = { type: 'location', city: 'Kathmandu' };
    expect(isRoutineLocationDue(trigger, 'kathmandu')).toBe(true);
    expect(isRoutineLocationDue(trigger, '  Kathmandu  ')).toBe(true);
    expect(isRoutineLocationDue({ type: 'location', city: '  pokhara ' }, 'Pokhara')).toBe(true);
  });

  it('is not due for a different city or an empty one', () => {
    expect(isRoutineLocationDue({ type: 'location', city: 'Kathmandu' }, 'Pokhara')).toBe(false);
    expect(isRoutineLocationDue({ type: 'location', city: '' }, 'Kathmandu')).toBe(false);
    expect(isRoutineLocationDue({ type: 'location', city: 'Kathmandu' }, '')).toBe(false);
  });

  it('is false for non-location triggers or missing input', () => {
    expect(isRoutineLocationDue({ type: 'manual' }, 'Kathmandu')).toBe(false);
    expect(isRoutineLocationDue(null, 'Kathmandu')).toBe(false);
    expect(isRoutineLocationDue(undefined, 'Kathmandu')).toBe(false);
    expect(isRoutineLocationDue({ type: 'location', city: 'Kathmandu' }, null)).toBe(false);
  });

  it('is false for a whitespace-only or non-string city', () => {
    expect(isRoutineLocationDue({ type: 'location', city: '   ' }, '   ')).toBe(false);
    expect(isRoutineLocationDue({ type: 'location', city: 'Kathmandu' }, 123)).toBe(false);
    expect(isRoutineLocationDue({ type: 'location', city: 123 }, 'Kathmandu')).toBe(false);
  });
});

describe('isRoutineBatteryDue', () => {
  it('is due when level is at or below the threshold', () => {
    const trigger = { type: 'battery', level: 20 };
    expect(isRoutineBatteryDue(trigger, 20, false)).toBe(true);
    expect(isRoutineBatteryDue(trigger, 15, false)).toBe(true);
    expect(isRoutineBatteryDue(trigger, 21, false)).toBe(false);
  });

  it('honours the charging constraint when set', () => {
    const onlyWhileNotCharging = { type: 'battery', level: 20, charging: false };
    expect(isRoutineBatteryDue(onlyWhileNotCharging, 10, false)).toBe(true);
    expect(isRoutineBatteryDue(onlyWhileNotCharging, 10, true)).toBe(false);

    const onlyWhileCharging = { type: 'battery', level: 20, charging: true };
    expect(isRoutineBatteryDue(onlyWhileCharging, 10, true)).toBe(true);
    expect(isRoutineBatteryDue(onlyWhileCharging, 10, false)).toBe(false);
  });

  it('ignores charging when it is not an explicit boolean', () => {
    const trigger = { type: 'battery', level: 20 };
    expect(isRoutineBatteryDue(trigger, 10, true)).toBe(true);
    expect(isRoutineBatteryDue(trigger, 10, false)).toBe(true);
  });

  it('is false for non-battery triggers or missing levels', () => {
    expect(isRoutineBatteryDue({ type: 'manual' }, 10, false)).toBe(false);
    expect(isRoutineBatteryDue(null, 10, false)).toBe(false);
    expect(isRoutineBatteryDue({ type: 'battery', level: null }, 10, false)).toBe(false);
    expect(isRoutineBatteryDue({ type: 'battery', level: 20 }, null, false)).toBe(false);
    expect(isRoutineBatteryDue({ type: 'battery', level: 20 }, '10', false)).toBe(false);
  });

  it('is due at a zero-level boundary', () => {
    expect(isRoutineBatteryDue({ type: 'battery', level: 0 }, 0, false)).toBe(true);
    expect(isRoutineBatteryDue({ type: 'battery', level: 0 }, 1, false)).toBe(false);
  });

  it('does not fire when the charging constraint is set but the current state is unknown', () => {
    const trigger = { type: 'battery', level: 20, charging: true };
    expect(isRoutineBatteryDue(trigger, 10, undefined)).toBe(false);
  });
});

describe('isAppTriggerMatch', () => {
  it('matches an exact hostname, case-insensitively', () => {
    const trigger = { type: 'app', url: 'github.com' };
    expect(isAppTriggerMatch(trigger, 'https://github.com/repo')).toBe(true);
    expect(isAppTriggerMatch(trigger, 'https://GITHUB.com/repo')).toBe(true);
    expect(isAppTriggerMatch(trigger, 'https://www.github.com/repo')).toBe(true);
  });

  it('matches subdomains of the trigger hostname', () => {
    const trigger = { type: 'app', url: 'github.com' };
    expect(isAppTriggerMatch(trigger, 'https://gist.github.com/x')).toBe(true);
    expect(isAppTriggerMatch(trigger, 'https://docs.github.com/x')).toBe(true);
  });

  it('does not match an unrelated hostname', () => {
    const trigger = { type: 'app', url: 'github.com' };
    expect(isAppTriggerMatch(trigger, 'https://example.com')).toBe(false);
    expect(isAppTriggerMatch(trigger, 'https://notgithub.com')).toBe(false);
  });

  it('normalizes the trigger itself when it is a full URL', () => {
    const trigger = { type: 'app', url: 'https://www.github.com/path?q=1' };
    expect(isAppTriggerMatch(trigger, 'https://github.com/repo')).toBe(true);
  });

  it('falls back to a plain string when the url is not a valid URL', () => {
    const trigger = { type: 'app', url: 'github.com' };
    expect(isAppTriggerMatch(trigger, 'github.com')).toBe(true);
  });

  it('is false for non-app triggers, empty urls and missing input', () => {
    expect(isAppTriggerMatch({ type: 'manual' }, 'https://github.com')).toBe(false);
    expect(isAppTriggerMatch({ type: 'app', url: '' }, 'https://github.com')).toBe(false);
    expect(isAppTriggerMatch({ type: 'app', url: 'github.com' }, '')).toBe(false);
    expect(isAppTriggerMatch(null, 'https://github.com')).toBe(false);
    expect(isAppTriggerMatch(undefined, 'https://github.com')).toBe(false);
  });

  it('matches a deeper subdomain and strips the protocol', () => {
    const trigger = { type: 'app', url: 'github.com' };
    expect(isAppTriggerMatch(trigger, 'https://a.b.github.com/x')).toBe(true);
    expect(isAppTriggerMatch(trigger, 'http://github.com/x')).toBe(true);
  });

  it('strips the port from a full-URL trigger and tab URL', () => {
    expect(isAppTriggerMatch({ type: 'app', url: 'github.com' }, 'https://github.com:443')).toBe(true);
    expect(isAppTriggerMatch({ type: 'app', url: 'https://github.com:8080' }, 'https://github.com/x')).toBe(true);
  });

  it('is false for javascript:, malformed and empty tab urls', () => {
    const trigger = { type: 'app', url: 'github.com' };
    expect(isAppTriggerMatch(trigger, 'javascript:alert(1)')).toBe(false);
    expect(isAppTriggerMatch(trigger, 'not a url with spaces')).toBe(false);
    expect(isAppTriggerMatch(trigger, '')).toBe(false);
  });
});

describe('reduceRoutinesForSw', () => {
  it('returns an empty array for non-array input', () => {
    expect(reduceRoutinesForSw(null)).toEqual([]);
    expect(reduceRoutinesForSw({})).toEqual([]);
    expect(reduceRoutinesForSw(undefined)).toEqual([]);
  });

  it('keeps only enabled schedule routines with SW-firable actions', () => {
    const routines = normalizeRoutines([
      {
        id: 'rout_sched',
        name: 'Morning focus',
        trigger: { type: 'schedule', time: '09:00', days: [1, 2] },
        actions: [
          { type: 'notify', params: { title: 'Focus', body: 'Time to focus' } },
          { type: 'activateProfile', params: { profileId: 'prof_work' } },
          { type: 'setTheme', params: { mode: 'dark' } },
        ],
      },
      {
        id: 'rout_manual',
        name: 'Manual only',
        trigger: { type: 'manual' },
        actions: [{ type: 'notify', params: { title: 'Manual' } }],
      },
      {
        id: 'rout_disabled',
        name: 'Disabled schedule',
        enabled: false,
        trigger: { type: 'schedule', time: '10:00', days: [3] },
        actions: [{ type: 'notify', params: { title: 'Nope' } }],
      },
      {
        id: 'rout_page_only',
        name: 'Page-only actions',
        trigger: { type: 'schedule', time: '11:00', days: [4] },
        actions: [{ type: 'setTheme', params: { mode: 'dark' } }],
      },
      {
        id: 'rout_location',
        name: 'Location routine',
        trigger: { type: 'location', city: 'Kathmandu' },
        actions: [{ type: 'notify', params: { title: 'Loc' } }],
      },
    ]);

    const out = reduceRoutinesForSw(routines);
    expect(out).toHaveLength(1);
    expect(out[0]).toEqual({
      id: 'rout_sched',
      name: 'Morning focus',
      trigger: { type: 'schedule', time: '09:00', days: [1, 2], url: '' },
      actions: [
        { type: 'notify', params: { title: 'Focus', body: 'Time to focus' } },
        { type: 'activateProfile', params: { profileId: 'prof_work' } },
      ],
    });
  });

  it('drops the non-SW trigger fields and shares no references', () => {
    const routines = normalizeRoutines([
      {
        id: 'rout_a',
        trigger: { type: 'schedule', time: '08:00', days: [0], city: 'Kathmandu', level: 30, charging: true },
        actions: [{ type: 'notify', params: { title: 'T' } }],
      },
    ]);
    const out = reduceRoutinesForSw(routines);
    expect(out[0].trigger).toEqual({ type: 'schedule', time: '08:00', days: [0], url: '' });
    expect(out[0].trigger).not.toBe(routines[0].trigger);
    expect(out[0].trigger.days).not.toBe(routines[0].trigger.days);
    expect(out[0].actions[0]).not.toBe(routines[0].actions[0]);
    expect(out[0].actions[0].params).not.toBe(routines[0].actions[0].params);
  });

  it('includes app-triggered routines and mirrors their url', () => {
    const routines = normalizeRoutines([
      {
        id: 'rout_app',
        name: 'GitHub focus',
        trigger: { type: 'app', url: '  github.com  ' },
        actions: [{ type: 'notify', params: { title: 'GitHub' } }],
      },
      {
        id: 'rout_app_page_only',
        name: 'Page-only app action',
        trigger: { type: 'app', url: 'youtube.com' },
        actions: [{ type: 'setTheme', params: { mode: 'dark' } }],
      },
      {
        id: 'rout_manual',
        trigger: { type: 'manual' },
        actions: [{ type: 'notify', params: { title: 'Manual' } }],
      },
    ]);

    const out = reduceRoutinesForSw(routines);
    expect(out).toHaveLength(1);
    expect(out[0]).toEqual({
      id: 'rout_app',
      name: 'GitHub focus',
      trigger: { type: 'app', time: null, days: [], url: 'github.com' },
      actions: [{ type: 'notify', params: { title: 'GitHub' } }],
    });
  });

  it('exposes the SW action types', () => {
    expect(SW_ROUTINE_ACTION_TYPES).toEqual([
      'notify',
      'activateProfile',
      'openTab',
      'openTabGroup',
      'runFlow',
    ]);
  });

  it('keeps openTab and openTabGroup actions', () => {
    const routines = normalizeRoutines([
      {
        id: 'rout_tabs',
        trigger: { type: 'app', url: 'github.com' },
        actions: [
          { type: 'openTab', params: { url: 'https://github.com' } },
          { type: 'openTabGroup', params: { urls: ['https://a.com', 'https://b.com'] } },
        ],
      },
    ]);
    const out = reduceRoutinesForSw(routines);
    expect(out).toHaveLength(1);
    expect(out[0].actions.map((a) => a.type)).toEqual(['openTab', 'openTabGroup']);
  });

  it('strips fetchJson, embedUrl and toggleFocusSetting', () => {
    const routines = normalizeRoutines([
      {
        id: 'rout_page',
        trigger: { type: 'schedule', time: '09:00', days: [1] },
        actions: [
          { type: 'notify', params: { title: 'keep' } },
          { type: 'fetchJson', params: { url: 'https://x.com' } },
          { type: 'embedUrl', params: { url: 'https://x.com' } },
          { type: 'toggleFocusSetting', params: { key: 'tasks' } },
        ],
      },
    ]);
    const out = reduceRoutinesForSw(routines);
    expect(out).toHaveLength(1);
    expect(out[0].actions).toEqual([{ type: 'notify', params: { title: 'keep' } }]);
  });

  it('drops a routine whose only actions are page-only (no SW action)', () => {
    const routines = normalizeRoutines([
      {
        id: 'rout_embed',
        trigger: { type: 'schedule', time: '09:00', days: [1] },
        actions: [{ type: 'embedUrl', params: { url: 'https://x.com' } }],
      },
    ]);
    expect(reduceRoutinesForSw(routines)).toEqual([]);
  });
});
