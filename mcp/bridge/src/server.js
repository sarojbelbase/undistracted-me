/**
 * MCP server factory for the local bridge.
 *
 * Registers every `scope: 'local'` tool from mcp/shared/tools.js (the single
 * source of truth, copied to ./tools.js so the published package holds it) and
 * forwards each call to the connected extension through the injected
 * `dispatch` function. No tool metadata is redeclared here.
 *
 * @since 4.13.0
 */
import { McpServer, fromJsonSchema } from '@modelcontextprotocol/server';
import { toolsByScope } from './tools.js';
import { SERVER_NAME, SERVER_VERSION, NO_EXTENSION_MESSAGE } from './config.js';

/**
 * Builds an McpServer that forwards local tool calls to `dispatch`.
 *
 * @param {{ dispatch: (tool: string, args: object) => Promise<{ ok: boolean, data?: unknown, error?: string }>, name?: string, version?: string }} deps
 * @returns {McpServer}
 * @since 4.13.0
 */
export function createServer({
  dispatch,
  name = SERVER_NAME,
  version = SERVER_VERSION,
}) {
  const server = new McpServer({ name, version });

  for (const tool of toolsByScope('local')) {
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
      async (args) => toToolResult(await dispatch(tool.name, args ?? {})),
    );
  }

  return server;
}

/**
 * Maps a bridge dispatch result to an MCP tool result. A failed call becomes
 * an `isError` result; a successful object result is surfaced as both text and
 * structured content so MCP clients can consume it either way.
 *
 * @param {{ ok: boolean, data?: unknown, error?: string }} result
 * @returns {{ content: Array<{ type: 'text', text: string }>, isError?: boolean, structuredContent?: object }}
 * @since 4.13.0
 */
function toToolResult({ ok, data, error }) {
  if (!ok) {
    return {
      content: [{ type: 'text', text: error || NO_EXTENSION_MESSAGE }],
      isError: true,
    };
  }
  const text = typeof data === 'string' ? data : JSON.stringify(data ?? null);
  const isPlainObject = data !== null && typeof data === 'object' && !Array.isArray(data);
  return isPlainObject
    ? { content: [{ type: 'text', text }], structuredContent: data }
    : { content: [{ type: 'text', text }] };
}
