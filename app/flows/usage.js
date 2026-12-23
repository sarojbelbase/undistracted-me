/**
 * Which routines run which flow.
 *
 * Pure: takes the routines list, returns a map the Flows tab uses to show
 * "Used in N routines" and to warn before a flow is deleted or edited.
 *
 * @since 5.4.0
 */

/**
 * @param {object[]} routines The routines of the profile in use.
 * @returns {Record<string, {id:string,name:string,enabled:boolean,trigger:string}[]>}
 *   Routines per flow id. A routine that runs the same flow twice counts once.
 */
export function routineUsage(routines) {
  const out = {};
  for (const routine of Array.isArray(routines) ? routines : []) {
    const seen = new Set();
    for (const action of Array.isArray(routine?.actions) ? routine.actions : []) {
      const flowId = action?.type === 'runFlow' ? action.params?.flowId : null;
      if (typeof flowId !== 'string' || !flowId || seen.has(flowId)) continue;
      seen.add(flowId);
      (out[flowId] ??= []).push({
        id: routine.id,
        name: routine.name || 'Untitled routine',
        enabled: routine.enabled === true,
        trigger: routine.trigger?.type ?? 'manual',
      });
    }
  }
  return out;
}
