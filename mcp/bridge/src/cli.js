#!/usr/bin/env node
/**
 * Command-line entry point for the Undistracted Me MCP bridge.
 *
 * Subcommands:
 *   run     (default) start the bridge: MCP over stdio plus the loopback
 *           WebSocket that the extension pairs to
 *   pair    print the pairing code and instructions
 *   status  print connected and paired state plus the active port
 *   reset   delete the stored token and pairing state
 *
 * @since 4.13.0
 */
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server.js';
import { createBridge } from './bridge.js';
import { ensureToken, readToken, readState, resetToken, writeState } from './store.js';
import { resolvePort, SERVER_NAME, SERVER_VERSION } from './config.js';

const HELP = `undistracted-me-mcp ${SERVER_VERSION}

Usage:
  undistracted-me-mcp [command]

Commands:
  run     start the bridge (default)
  pair    print the pairing code and instructions
  status  print connected and paired state plus the active port
  reset   delete the stored token and pairing state

Options:
  -h, --help     show this help
  -v, --version  print the version
`;

function printHelp() {
  process.stdout.write(HELP);
}

function commandPair() {
  const token = ensureToken();
  process.stdout.write(`Pairing code: ${token}\n\n`);
  process.stdout.write(
    'Open Undistracted Me, go to Settings, open the AI tab and paste this code to pair.\n',
  );
}

function commandStatus() {
  const token = readToken();
  const state = readState();
  const paired = state?.pairedAt
    ? `yes (${state.browser ?? 'unknown'} ${state.extVersion ?? ''})`
    : 'no';
  const connected = state?.connected ? 'yes' : 'no';
  const port = state?.port ? String(state.port) : 'not running';
  process.stdout.write(`Token: ${token ? 'present' : 'missing'}\n`);
  process.stdout.write(`Paired: ${paired}\n`);
  process.stdout.write(`Connected: ${connected}\n`);
  process.stdout.write(`Port: ${port}\n`);
}

function commandReset() {
  resetToken();
  process.stdout.write('Pairing reset. The token and pairing state were deleted.\n');
}

async function commandRun() {
  // MCP speaks over stdout, so every log line must go to stderr.
  const logger = {
    info: (...args) => process.stderr.write(`[undistracted-me-mcp] ${args.join(' ')}\n`),
    error: (...args) => process.stderr.write(`[undistracted-me-mcp] ${args.join(' ')}\n`),
  };

  const token = ensureToken();
  const bridge = createBridge({ token, port: resolvePort(), logger });
  await bridge.start();

  // Record the active port (and clear the connected flag) so the `status`
  // command can report where the bridge is listening. Non-fatal on failure.
  try {
    writeState({ port: bridge.getPort(), connected: false });
  } catch {
    /* state persistence must not kill the bridge */
  }

  const server = createServer({
    dispatch: (tool, args) => bridge.dispatch(tool, args),
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await bridge.close().catch(() => {});
    await server.close().catch(() => {});
  };

  process.stdin.on('end', shutdown);
  process.stdin.on('close', shutdown);
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

async function main() {
  const [command = 'run'] = process.argv.slice(2);
  switch (command) {
    case 'run':
      return commandRun();
    case 'pair':
      return commandPair();
    case 'status':
      return commandStatus();
    case 'reset':
      return commandReset();
    case '--help':
    case '-h':
    case 'help':
      return printHelp();
    case '--version':
    case '-v':
    case 'version':
      return process.stdout.write(`${SERVER_NAME} ${SERVER_VERSION}\n`);
    default:
      process.stderr.write(`Unknown command "${command}". Run with --help for usage.\n`);
      process.exitCode = 1;
  }
}

main().catch((err) => {
  process.stderr.write(`${err && err.stack ? err.stack : err}\n`);
  process.exitCode = 1;
});
