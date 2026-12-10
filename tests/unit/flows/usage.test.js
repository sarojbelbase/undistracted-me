import { describe, it, expect } from 'vitest';
import { routineUsage } from '../../../app/flows/usage.js';

const run = (flowId) => ({ type: 'runFlow', params: { flowId } });

describe('routineUsage', () => {
  it('maps each flow to the routines that run it', () => {
    const profiles = [
      {
        name: 'Work',
        routines: [
          { id: 'r1', name: 'Start day', enabled: true, trigger: { type: 'schedule' }, actions: [run('f1'), run('f2')] },
          { id: 'r2', name: 'Check in', enabled: false, trigger: { type: 'manual' }, actions: [run('f1')] },
        ],
      },
      { name: 'Home', routines: [{ id: 'r3', name: '', enabled: true, trigger: { type: 'manual' }, actions: [run('f2')] }] },
    ];
    const usage = routineUsage(profiles);
    expect(usage.f1.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(usage.f2.map((r) => r.id)).toEqual(['r1', 'r3']);
    expect(usage.f1[0]).toMatchObject({ profile: 'Work', enabled: true, trigger: 'schedule' });
    expect(usage.f1[1].enabled).toBe(false);
    expect(usage.f2[1].name).toBe('Untitled routine');
  });

  it('counts a routine once when it runs the same flow twice', () => {
    const usage = routineUsage([{ name: 'P', routines: [{ id: 'r1', actions: [run('f1'), run('f1')] }] }]);
    expect(usage.f1).toHaveLength(1);
  });

  it('ignores other actions, empty flow ids and malformed data', () => {
    expect(routineUsage(undefined)).toEqual({});
    expect(routineUsage([null, { routines: null }, { routines: [{ id: 'r', actions: [{ type: 'notify' }, run(''), run(7), null] }] }])).toEqual({});
  });
});
