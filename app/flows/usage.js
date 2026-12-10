/**
 * Which routines run which flow.
 *
 * Pure: takes the profiles list, returns a map the Flows tab uses to show
 * "Used in N routines" and to warn before a flow is deleted or edited.
 *
 * @since 5.4.0
 */

/**
 * @param {object[]} profiles Profiles, each with an optional `routines` list.
 * @returns {Record<string, {id:string,name:string,profile:string,enabled:boolean,trigger:string}[]>}
 *   Routines per flow id. A routine that runs the same flow twice counts once.
 */
export function routineUsage(profiles) {
  const out = {};
  for (const profile of Array.isArray(profiles) ? profiles : []) {
    for (const routine of Array.isArray(profile?.routines) ? profile.routines : []) {
      const seen = new Set();
      for (const action of Array.isArray(routine?.actions) ? routine.actions : []) {
        const flowId = action?.type === 'runFlow' ? action.params?.flowId : null;
        if (typeof flowId !== 'string' || !flowId || seen.has(flowId)) continue;
        seen.add(flowId);
        (out[flowId] ??= []).push({
          id: routine.id,
          name: routine.name || 'Untitled routine',
          profile: profile.name ?? '',
          enabled: routine.enabled === true,
          trigger: routine.trigger?.type ?? 'manual',
        });
      }
    }
  }
  return out;
}
