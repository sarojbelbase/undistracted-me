/**
 * Pure pre-call guards for local MCP tool dispatch.
 *
 * Every guard here is a pure function of its inputs: no chrome access, no
 * storage, no network. The bridge reads the `um_mcp` config and calls these
 * before a handler runs, so the security surface is testable without a live
 * socket or extension runtime.
 *
 * @since 4.13.0
 */
import { RATE_LIMIT, RATE_WINDOW_MS, MAX_STRING_LEN, MAX_ARRAY_LEN } from './config.js';

/**
 * Maps each local tool to the feature group that gates it. The group names
 * line up with the `um_mcp.groups` flags the Settings UI exposes.
 */
const TOOL_GROUPS = {
  list_blocked_sites: 'blocking',
  block_site: 'blocking',
  list_pocket_folders: 'pocket',
  search_pocket: 'pocket',
  save_to_pocket: 'pocket',
  list_upcoming_events: 'events',
  list_profiles: 'profiles',
  activate_profile: 'profiles',
  list_subscriptions: 'subscriptions',
  add_subscription: 'subscriptions',
};

/**
 * Returns true when a tool of the given tier may run. Read tools always run;
 * write tools only run when the user has turned on write access.
 *
 * @param {'read'|'write'} toolTier
 * @param {boolean} allowWrites
 * @returns {boolean}
 * @since 4.13.0
 */
export function allowedTier(toolTier, allowWrites) {
  if (toolTier !== 'write') return true;
  return allowWrites === true;
}

/**
 * Returns the group name a tool belongs to, or null when it has no group.
 *
 * @param {string} toolName
 * @returns {string|null}
 * @since 4.13.0
 */
export function groupFor(toolName) {
  return TOOL_GROUPS[toolName] ?? null;
}

/**
 * Returns true when a tool's group is allowed. A tool with no group always
 * runs; a group runs only when its flag is explicitly true.
 *
 * @param {string|null} group
 * @param {Record<string, boolean>|undefined} groups
 * @returns {boolean}
 * @since 4.13.0
 */
export function groupEnabled(group, groups) {
  if (!group) return true;
  return groups?.[group] === true;
}

/**
 * Fixed-window global rate limit. `state` is the opaque state object returned
 * on the previous call (or null for the first call). Returns whether the call
 * is allowed and the state to pass next time.
 *
 * @param {{ windowStart: number, count: number }|null} state
 * @param {number} now epoch ms
 * @param {{ limit?: number, windowMs?: number }} [options]
 * @returns {{ allowed: boolean, state: { windowStart: number, count: number } }}
 * @since 4.13.0
 */
export function enforceRateLimit(
  state,
  now,
  { limit = RATE_LIMIT, windowMs = RATE_WINDOW_MS } = {},
) {
  const current =
    state && now - state.windowStart < windowMs ? state : { windowStart: now, count: 0 };
  const next = { windowStart: current.windowStart, count: current.count + 1 };
  return { allowed: next.count <= limit, state: next };
}

/**
 * Rejects an argument object over the size caps. Returns null when the args
 * are acceptable, or a human-readable error string when a string exceeds
 * MAX_STRING_LEN characters or an array exceeds MAX_ARRAY_LEN items.
 *
 * @param {object} args
 * @param {object} [tool]
 * @returns {string|null}
 * @since 4.13.0
 */
export function enforceSizeCaps(args, tool) {
  if (args === null || typeof args !== 'object') return null;
  const values = Array.isArray(args) ? args : Object.values(args);
  for (const value of values) {
    if (typeof value === 'string' && value.length > MAX_STRING_LEN) {
      return `"${tool?.name ?? 'tool'}" argument is too long (over ${MAX_STRING_LEN} characters).`;
    }
    if (Array.isArray(value) && value.length > MAX_ARRAY_LEN) {
      return `"${tool?.name ?? 'tool'}" argument has too many items (over ${MAX_ARRAY_LEN}).`;
    }
  }
  return null;
}

/**
 * Sanitizes untrusted output (used for `search_pocket` results, whose source
 * is user-saved content). Arrays are capped to `cap` items, strings are
 * truncated to MAX_STRING_LEN characters and objects are walked recursively.
 * Everything else passes through unchanged.
 *
 * @param {unknown} value
 * @param {number} cap maximum array length to keep
 * @returns {unknown}
 * @since 4.13.0
 */
/** Maximum object/array nesting depth before a value is dropped. */
const MAX_DEPTH = 8;

export function wrapUntrusted(value, cap) {
  return wrapUntrustedDepth(value, cap, 0, new WeakSet());
}

function wrapUntrustedDepth(value, cap, depth, seen) {
  if (depth > MAX_DEPTH) return undefined;
  if (Array.isArray(value)) {
    return value.slice(0, cap).map((item) => wrapUntrustedDepth(item, cap, depth + 1, seen));
  }
  if (typeof value === 'string') {
    return value.length > MAX_STRING_LEN ? value.slice(0, MAX_STRING_LEN) : value;
  }
  if (value && typeof value === 'object') {
    // Guard against cyclic references (would otherwise recurse until overflow).
    if (seen.has(value)) return undefined;
    seen.add(value);
    const out = {};
    for (const key of Object.keys(value)) out[key] = wrapUntrustedDepth(value[key], cap, depth + 1, seen);
    seen.delete(value);
    return out;
  }
  return value;
}
