/**
 * ConnectionLine: the one memorable element of the AI tab.
 *
 *   (browser) --------- (bridge) --------- (your AI app)
 *
 * Three nodes and two wires that answer "is it working?" before anyone reads a
 * word. It is deliberately honest about what the extension can actually know:
 *
 *   - Wire 1 (browser to bridge) is the WebSocket the extension owns, so its
 *     state comes straight from `um_mcp_status`.
 *   - Wire 2 (bridge to AI app) is stdio, which the extension cannot observe. It
 *     only lights when a tool call arrived recently, which is real evidence that
 *     an AI app is on the other end. Otherwise it stays dashed, never green.
 *
 * States (see deriveConnection):
 *   off            everything muted
 *   needs-pairing  browser lit, wire 1 dashed and still
 *   waiting        wire 1 dashed and flowing (it is trying)
 *   connected      wire 1 solid, bridge lit
 *   error, refused wire 1 in the danger colour
 *   replaced       wire 1 dashed and still (another browser has the bridge)
 *
 * Motion: only the "waiting" wire moves, and it stops under reduced motion.
 * Colour is never the only cue: the status text below the line says the same
 * thing in words, and the graphic itself carries a text label via role="img".
 *
 * Props:
 *   state      - result of deriveConnection()
 *   lastCallAt - epoch ms of the most recent tool call, or undefined
 *   now        - epoch ms, injectable for tests
 *
 * @since 5.1.0
 */
import { Window, TerminalFill, Robot } from '../../../icons';
import { RECENT_CALL_WINDOW_MS } from './mcpCopy';
import { ai } from '../copy/ai';

const Node = ({ icon, label, on }) => (
  <div className={`um-conn__node ${on ? 'is-on' : ''}`}>
    <span className="um-conn__dot" aria-hidden="true">
      {icon}
    </span>
    <span className="um-conn__label">{label}</span>
  </div>
);

const Wire = ({ on = false, flow = false, error = false }) => {
  const cls = ['um-conn__wire', on && 'is-on', flow && 'is-flow', error && 'is-error']
    .filter(Boolean)
    .join(' ');
  return <span className={cls} aria-hidden="true" />;
};

export function ConnectionLine({ state, lastCallAt, now = Date.now() }) {
  const browserOn = state !== 'off';
  const bridgeOn = state === 'connected';
  const aiOn =
    bridgeOn && typeof lastCallAt === 'number' && now - lastCallAt < RECENT_CALL_WINDOW_MS;

  return (
    <div className="um-conn" data-state={state} role="img" aria-label={ai.text.line[state]}>
      <Node icon={<Window size={15} />} label={ai.text.nodes.browser} on={browserOn} />
      <Wire on={bridgeOn} flow={state === 'waiting'} error={state === 'error' || state === 'refused'} />
      <Node icon={<TerminalFill size={14} />} label={ai.text.nodes.bridge} on={bridgeOn} />
      <Wire on={aiOn} />
      <Node icon={<Robot size={16} />} label={ai.text.nodes.app} on={aiOn} />
    </div>
  );
}
