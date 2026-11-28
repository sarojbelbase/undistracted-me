/**
 * Local MCP tool registry.
 *
 * Maps a tool name to an async handler `(args) => data` that returns the
 * result data or throws on failure. The bridge resolves the handler, runs the
 * guard, then calls it and wraps a thrown Error into an error result.
 *
 * This task only defines the interface and registers a clear "not implemented
 * yet" placeholder for each of the 8 local tools. M2-04 overwrites them via
 * registerHandler() without touching bridge.js.
 *
 * @since 4.13.0
 */
import { toolsByScope } from '../../mcp/shared/tools.js';

const handlers = new Map();

/**
 * Registers (or replaces) the handler for a local tool.
 *
 * @param {string} name
 * @param {(args: object) => Promise<unknown>|unknown} fn
 * @since 4.13.0
 */
export function registerHandler(name, fn) {
  if (typeof fn !== 'function') throw new TypeError(`handler for "${name}" must be a function`);
  handlers.set(name, fn);
}

/**
 * Returns the handler registered for a tool, or undefined.
 *
 * @param {string} name
 * @returns {(args: object) => Promise<unknown>|unknown|undefined}
 * @since 4.13.0
 */
export function getHandler(name) {
  return handlers.get(name);
}

/** Builds a placeholder that rejects with a clear not-implemented error. */
function notImplemented(name) {
  return async () => {
    throw new Error(`${name} is not implemented yet.`);
  };
}

// Register a placeholder for every local tool. The names come from the shared
// manifest, so this can never drift from mcp/shared/tools.js.
for (const tool of toolsByScope('local')) {
  registerHandler(tool.name, notImplemented(tool.name));
}
