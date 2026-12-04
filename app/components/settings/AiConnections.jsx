/**
 * AI access (Settings tab).
 *
 * Same data contract as v1: it only reads and writes `um_mcp` and
 * `um_mcp_activity` in chrome.storage.local through useMcpConfig / useMcpActivity.
 * One addition: it READS `um_mcp_status` (useMcpStatus), written by the service
 * worker, so the tab can finally show a live state.
 *
 * Layout, top to bottom (progressive disclosure, one job per section):
 *
 *   AI access  [Beta]                                        [ switch ]
 *   Let Claude, Cursor and other AI apps use Undistracted Me...
 *
 *   +- status --------------------------------------------------+
 *   |  (browser) ----- (bridge) ----- (your AI app)            |
 *   |  Waiting for your AI app                                 |
 *   +----------------------------------------------------------+
 *
 *   Set up              only while turned on; collapses when connected
 *   What AI can do      [ Read only | Can make changes ] + four group cards
 *   Recent activity     readable log
 *   shield  Runs on 127.0.0.1. Nothing leaves this device.   How it works
 *
 * What changed from v1:
 *   - no live status            -> ConnectionLine + derived state copy
 *   - tool names in the UI      -> plain-language chips and activity rows
 *   - pairing field open while off -> set-up shows only when turned on
 *   - a "Beta" alert banner competing with the content -> a small badge
 *   - no way to un-pair         -> Forget, inline confirm
 *   - copy the command by hand  -> Copy buttons
 *
 * Access is a MODEL, not four switches: a global level (read only / can make
 * changes) plus per-group switches. The cards show the consequence of the level,
 * so nobody has to read a paragraph to know what "Allow changes" means.
 *
 * Styling: app/styles/_v5-polish.scss (.um-ai*, .um-panel, .um-conn*, ...).
 *
 * @since 4.13.0
 */
import { useMemo } from 'react';
import { ShieldCheck } from '../../icons';
import { Toggle } from '../ui/Toggle';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import { SectionLabel } from './profileVisuals';
import { ConnectionLine } from './ai/ConnectionLine';
import { SetupSteps } from './ai/SetupSteps';
import { AccessCard } from './ai/AccessCard';
import { ActivityList } from './ai/ActivityList';
import { ACCESS_GROUPS, STATE_COPY, MCP_DOCS_URL, deriveConnection } from './ai/mcpCopy';
import { LOOPBACK_ORIGIN } from '../../mcp/config.js';
import { track, TELEMETRY_EVENTS } from '../../utilities/telemetry';
import { useMcpConfig, useMcpActivity, maskToken, hasStorage } from '../../hooks/useMcpConfig';
import { useMcpStatus } from '../../hooks/useMcpStatus';

const ACCESS_LEVELS = [
  { label: 'Read only', value: 'read' },
  { label: 'Can make changes', value: 'write' },
];

/** `10:42` from the epoch ms the bridge reported, or an empty string. */
function clockTime(ms) {
  if (typeof ms !== 'number') return '';
  try {
    return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const AiConnections = () => {
  const { config, update } = useMcpConfig();
  const status = useMcpStatus();
  const activity = useMcpActivity();

  // The MCP bridge runs in the service worker over chrome.storage.local and a
  // loopback WebSocket, none of which exist on the web build. Everything below
  // is greyed out there instead of pretending to work.
  const supported = hasStorage();

  // Activity is stored oldest-last; show the newest 20, newest first.
  const recent = useMemo(() => activity.slice(-20).reverse(), [activity]);

  const state = deriveConnection(config, status);
  const copy = STATE_COPY[state];

  const details = [];
  if (state === 'connected' && status?.port) details.push(`port ${status.port}`);
  if (state === 'connected' && status?.since) details.push(`since ${clockTime(status.since)}`);
  const statusBody = details.length
    ? `${copy.body.replace(/\.$/, '')} (${details.join(', ')}).`
    : copy.body;

  // Same as v1: the loopback host permission is optional and best-effort (a
  // loopback WebSocket does not strictly need it, see app/mcp/bridge.js), so a
  // refusal never blocks the toggle. It must be requested from a user gesture,
  // so this runs inside the click that enables the tab. Real connection problems
  // surface honestly through the status line instead of a guess about permissions.
  const requestLoopback = () => {
    try {
      Promise.resolve(chrome?.permissions?.request?.({ origins: [LOOPBACK_ORIGIN] })).catch(() => {});
    } catch {
      /* permissions API unavailable (web build) */
    }
  };

  const handleEnable = (enabled) => {
    if (enabled) requestLoopback();
    update({ enabled });
    track(enabled ? TELEMETRY_EVENTS.MCP_ENABLED : TELEMETRY_EVENTS.MCP_DISABLED);
  };

  const handlePair = (token) => {
    update({ token });
    track(TELEMETRY_EVENTS.MCP_PAIRED);
  };

  return (
    <div className="um-ai">
      {/* Header: title, beta badge, master switch */}
      <header className="um-ai__head">
        <div>
          <h3 className="um-ai__title">
            AI access
            <span className="um-badge">Beta</span>
          </h3>
          <p className="um-ai__sub">
            Let Claude, Cursor and other AI apps use Undistracted Me. Everything stays on this
            device.
          </p>
        </div>
        <Toggle checked={config.enabled} onChange={handleEnable} ariaLabel="AI access" disabled={!supported} />
      </header>

      {!supported && (
        <p className="um-ai__unsupported" role="note">
          AI access is only available in the browser extension.
        </p>
      )}

      <div className="um-ai__body" inert={!supported} aria-disabled={!supported || undefined}>
      {/* Status: the line, then one sentence */}
      <section className="um-panel um-ai__status" aria-label="Connection status">
        <ConnectionLine state={state} lastCallAt={recent[0]?.time} />
        <div className="um-ai__statusrow">
          <div aria-live="polite">
            <p className="um-ai__statustitle">{copy.title}</p>
            <p className="um-ai__statusbody">{statusBody}</p>
          </div>
          {state === 'off' && (
            <Button variant="primary" size="sm" onClick={() => handleEnable(true)}>
              Turn on
            </Button>
          )}
        </div>
      </section>

      {/* Set up: only while turned on */}
      {config.enabled && (
        <section>
          <SectionLabel>Set up</SectionLabel>
          <SetupSteps
            paired={Boolean(config.token)}
            connected={state === 'connected'}
            maskedToken={maskToken(config.token)}
            onPair={handlePair}
            onUnpair={() => update({ token: '' })}
          />
        </section>
      )}

      {/* Access: a level, then four groups. Inert until turned on. */}
      <section
        className="um-ai__access"
        inert={!config.enabled}
        aria-disabled={!config.enabled || undefined}
      >
        <SectionLabel>What AI can do</SectionLabel>
        <SegmentedControl
          ariaLabel="Access level"
          options={ACCESS_LEVELS}
          value={config.allowWrites ? 'write' : 'read'}
          onChange={(value) => update({ allowWrites: value === 'write' })}
        />
        <p className="um-ai__hint">
          {config.allowWrites
            ? 'AI can block sites, save to Pocket and switch profiles. Turn a group off to limit it.'
            : 'AI can look but not touch. Nothing changes on your behalf.'}
        </p>
        <div className="um-ai__groups">
          {ACCESS_GROUPS.map((group) => (
            <AccessCard
              key={group.key}
              group={group}
              enabled={config.groups[group.key]}
              canChange={config.allowWrites}
              onToggle={(value) => update({ groups: { [group.key]: value } })}
            />
          ))}
        </div>
      </section>

      {/* Activity */}
      <section>
        <SectionLabel>Recent activity</SectionLabel>
        <ActivityList entries={recent} />
      </section>

      {/* Privacy, said once, quietly */}
      <footer className="um-ai__foot">
        <ShieldCheck size={13} aria-hidden="true" />
        <span>Runs on 127.0.0.1. Nothing leaves this device.</span>
        <a href={MCP_DOCS_URL} target="_blank" rel="noreferrer">
          How it works
        </a>
      </footer>
      </div>
    </div>
  );
};
