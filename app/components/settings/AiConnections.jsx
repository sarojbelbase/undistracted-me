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
 *   Let AI apps like Claude and Cursor use this extension
 *
 *   +- status --------------------------------------------------+
 *   |  (browser) ----- (bridge) ----- (your AI app)            |
 *   |  Waiting for your AI app                                 |
 *   +----------------------------------------------------------+
 *
 *   Set up              only while turned on; collapses when connected
 *   What AI can do      [ Read only | Make changes ] + four group cards
 *   Recent activity     readable log; hidden while off and empty
 *   shield  Connects on this device only. Your AI app sees what it asks for.        How it works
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
import { SettingsHeading } from '../ui/SettingsSection';
import { SettingsRow } from '../ui/SettingsRow';
import { useMemo } from 'react';
import { ShieldCheck } from '../../icons';
import { Toggle } from '../ui/Toggle';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ConnectionLine } from './ai/ConnectionLine';
import { SetupSteps } from './ai/SetupSteps';
import { AccessCard } from './ai/AccessCard';
import { ActivityList } from './ai/ActivityList';
import { ACCESS_GROUPS, MCP_DOCS_URL, deriveConnection } from './ai/mcpCopy';
import { ai } from './copy/ai';
import { rowProps } from './copy/read';
import { track, TELEMETRY_EVENTS } from '../../utilities/telemetry';
import { useMcpConfig, useMcpActivity, maskToken, hasStorage } from '../../hooks/useMcpConfig';
import { useMcpStatus } from '../../hooks/useMcpStatus';

const { rows, text } = ai;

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

  // What "Make changes" allows right now: only the groups that are on.
  const on = Object.keys(text.access.can)
    .filter((key) => config.groups[key])
    .map((key) => text.access.can[key]);
  const changes = on.length > 1 ? `${on.slice(0, -1).join(', ')} and ${on.at(-1)}` : on[0];

  const state = deriveConnection(config, status);
  const copy = text.status[state];
  const statusBody = state === 'connected' ? copy.body(clockTime(status?.since)) : copy.body;

  // The loopback WebSocket is covered by the required `<all_urls>` host
  // permission, so enabling the tab does not ask for another permission. Real
  // connection problems surface honestly through the status line instead.
  const handleEnable = (enabled) => {
    update({ enabled });
    track(enabled ? TELEMETRY_EVENTS.MCP_ENABLED : TELEMETRY_EVENTS.MCP_DISABLED);
  };

  const handlePair = (token) => {
    update({ token });
    track(TELEMETRY_EVENTS.MCP_PAIRED);
  };

  return (
    <div className="um-ai">
      {/* The one switch. The status below follows it and has no button of its own. */}
      <div className="settings-rows">
        <SettingsRow
          {...rowProps(rows, 'ai-access')}
          label={<>{rows['ai-access'].label} <span className="um-badge">{text.beta}</span></>}
        >
          <Toggle checked={config.enabled} onChange={handleEnable} ariaLabel={rows['ai-access'].label} disabled={!supported} />
        </SettingsRow>
      </div>

      {!supported && (
        <p className="um-ai__unsupported" role="note">
          {text.extensionOnly}
        </p>
      )}

      <div className="um-ai__body" inert={!supported} aria-disabled={!supported || undefined}>
      {/* Status: the line, then one sentence */}
      <section className="um-panel um-ai__status" aria-label={text.status.aria}>
        <ConnectionLine state={state} lastCallAt={recent[0]?.time} />
        <div aria-live="polite">
          <p className="um-ai__statustitle">{copy.heading}</p>
          <p className="um-ai__statusbody">{statusBody}</p>
        </div>
      </section>

      {/* Set up: only while turned on */}
      {config.enabled && (
        <section data-setting="ai-setup">
          <SettingsHeading>{text.setup.title}</SettingsHeading>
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
        <SettingsHeading>{text.access.title}</SettingsHeading>
        <div className="settings-rows">
          <SettingsRow
            {...rowProps(rows, 'ai-level', config.allowWrites ? 'write' : 'read')}
            {...(config.allowWrites && { description: text.access.canDo(changes) })}
          >
            <SegmentedControl
              inline
              size="sm"
              ariaLabel={rows['ai-level'].label}
              options={rows['ai-level'].options}
              value={config.allowWrites ? 'write' : 'read'}
              onChange={(value) => update({ allowWrites: value === 'write' })}
            />
          </SettingsRow>
        </div>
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

      {/* Activity: an empty log says nothing while the feature is off */}
      {(config.enabled || recent.length > 0) && (
        <section data-setting="ai-activity">
          <SettingsHeading>{text.activity.title}</SettingsHeading>
          <ActivityList entries={recent} />
        </section>
      )}

      {/* Privacy, said once, quietly. Only the link between browser and app is
          local: what the app does with an answer is up to that app. */}
      <footer className="um-ai__foot">
        <ShieldCheck size={13} aria-hidden="true" />
        <span>{text.footFact}</span>
        <a href={MCP_DOCS_URL} target="_blank" rel="noreferrer">
          {text.howItWorks}
        </a>
      </footer>
      </div>
    </div>
  );
};
