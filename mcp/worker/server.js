/**
 * MCP server factory and stateless HTTP handler for the remote public tools.
 *
 * The manifest in mcp/shared/tools.js is the single source of truth for tool
 * definitions: this module reads each remote tool's name, title, description,
 * inputSchema and annotations straight from it and maps the name to a handler
 * in handlers.js. No tool metadata is redeclared here.
 *
 * @since 4.12.0
 */
import { McpServer, createMcpHandler, fromJsonSchema } from '@modelcontextprotocol/server';
import { toolsByScope } from '../shared/tools.js';
import { HANDLERS } from './handlers.js';
import { SERVER_NAME, SERVER_VERSION, nepseEnabled } from './config.js';

// The two NEPSE-backed tools. They can be disabled without a code change via
// the NEPSE_ENABLED env flag; see config.js for the TODO(terms) note.
const NEPSE_TOOL_NAMES = new Set(['search_nepse_companies', 'get_nepse_quote']);

/**
 * Builds a fresh McpServer and registers every remote tool from the manifest.
 * Called once per HTTP request so no server state is shared between requests.
 *
 * @param {{ env?: { NEPSE_ENABLED?: string } }} [deps]
 * @returns {McpServer}
 * @since 4.12.0
 */
export function createServer(deps = {}) {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  const enabled = nepseEnabled(deps.env);

  for (const tool of toolsByScope('remote')) {
    const handler = HANDLERS[tool.name];
    if (!handler) {
      // Contract guarantee: every remote tool in the manifest has a handler.
      throw new Error(`No handler registered for remote tool "${tool.name}".`);
    }

    if (NEPSE_TOOL_NAMES.has(tool.name) && !enabled) {
      continue; // TODO(terms): disabled until provider terms are cleared.
    }

    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: fromJsonSchema(tool.inputSchema),
        annotations: {
          readOnlyHint: tool.annotations.readOnlyHint,
          destructiveHint: tool.annotations.destructiveHint,
          idempotentHint: tool.annotations.idempotentHint,
          openWorldHint: tool.annotations.openWorldHint,
        },
      },
      async (args, ctx) => handler(args, { ...deps, signal: ctx?.mcpReq?.signal }),
    );
  }

  return server;
}

/**
 * Creates a stateless MCP HTTP handler. Each request builds a fresh server via
 * createServer() (the factory is invoked per request). The handler serves the
 * MCP 2026-07-28 streamable-HTTP baseline plus legacy 2025-era clients through
 * the SDK's default stateless compatibility path.
 *
 * @param {{ env?: { NEPSE_ENABLED?: string } }} [deps]
 * @returns {import('@modelcontextprotocol/server').McpHttpHandler}
 * @since 4.12.0
 */
export function createHandler(deps = {}) {
  return createMcpHandler(() => createServer(deps));
}
