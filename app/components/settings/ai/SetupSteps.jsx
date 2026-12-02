/**
 * SetupSteps: pairing, as a short numbered flow instead of a bare text field.
 *
 * Numbered markers are used here because this content really is a sequence: you
 * cannot add the bridge to an AI app before it is paired.
 *
 *   1  Pair the bridge        run a command, paste the code it prints
 *   2  Add it to your AI app  one command, plus a ready config for Claude Desktop
 *
 * Progressive disclosure: only the current step is open. Finished steps shrink to
 * a one-line summary, and once the bridge is connected the whole flow collapses
 * to "Set up complete" with a way back in.
 *
 * Fixes from the critique of v1:
 *   - The pairing command was prose with inline <code>; people had to select it
 *     by hand. It is now a command block with a Copy button.
 *   - "Repair" read as "fix this". It is now "Re-pair", and there is a way to
 *     "Forget" the pairing entirely. Forgetting asks inline, not in a modal.
 *   - Claude Desktop needs a JSON config the old tab never mentioned. It is here,
 *     collapsed, with a Copy button.
 *
 * Props:
 *   paired      - a token is stored
 *   connected   - the bridge reports a live connection
 *   maskedToken - display string from maskToken() (never the real token)
 *   onPair      - (token: string) => void
 *   onUnpair    - () => void  (clears the token)
 *
 * @since 5.1.0
 */
import { useEffect, useRef, useState } from 'react';
import { CheckLg, Clipboard, ClipboardCheck, ArrowRepeat } from 'react-bootstrap-icons';
import { Button } from '../../ui/Button';
import { Input } from '../../ui/Input';
import { IconButton } from '../../ui/IconButton';
import { BRIDGE_COMMANDS, CLAUDE_CONFIG } from './mcpCopy';

/** A monospace block with a Copy button. `multiline` renders a <pre>. */
export function CommandBlock({ value, label, multiline = false }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked: the text is still selectable */
    }
  };

  return (
    <div className={`um-cmd ${multiline ? 'um-cmd--multi' : ''}`}>
      {multiline ? <pre aria-label={label}>{value}</pre> : <code aria-label={label}>{value}</code>}
      <IconButton label={copied ? 'Copied' : `Copy ${label.toLowerCase()}`} size="sm" onClick={copy}>
        {copied ? <ClipboardCheck size={13} /> : <Clipboard size={13} />}
      </IconButton>
    </div>
  );
}

function Step({ n, done, current, title, summary, children }) {
  const cls = ['um-step', done && 'is-done', current && 'is-current'].filter(Boolean).join(' ');
  return (
    <li className={cls} aria-current={current ? 'step' : undefined}>
      <span className="um-step__marker" aria-hidden="true">
        {done ? <CheckLg size={11} /> : n}
      </span>
      <div className="um-step__main">
        <p className="um-step__title">{title}</p>
        {current ? <div className="um-step__body">{children}</div> : summary}
      </div>
    </li>
  );
}

export function SetupSteps({ paired, connected, maskedToken, onPair, onUnpair }) {
  const [draft, setDraft] = useState('');
  const [repairing, setRepairing] = useState(false);
  const [confirmForget, setConfirmForget] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // 1 = pair, 2 = add to AI app, 3 = all done (collapsed).
  const stage = !paired || repairing ? 1 : connected && !expanded ? 3 : 2;

  const save = () => {
    const token = draft.trim();
    if (!token) return;
    onPair(token);
    setDraft('');
    setRepairing(false);
  };

  if (stage === 3) {
    return (
      <div className="um-steps-done">
        <span className="um-step__marker" aria-hidden="true">
          <CheckLg size={11} />
        </span>
        <span>Set up complete</span>
        <Button variant="ghost" size="sm" onClick={() => setExpanded(true)}>
          Show steps
        </Button>
      </div>
    );
  }

  const pairedSummary = paired ? (
    <div className="um-step__summary">
      <span>Paired {maskedToken}</span>
      {confirmForget ? (
        <>
          <span className="um-step__ask">Forget this pairing?</span>
          <Button variant="ghost" size="sm" onClick={() => setConfirmForget(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              onUnpair();
              setConfirmForget(false);
            }}
          >
            Forget
          </Button>
        </>
      ) : (
        <>
          <Button variant="ghost" size="sm" onClick={() => setRepairing(true)}>
            <ArrowRepeat size={12} aria-hidden="true" />
            Re-pair
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirmForget(true)}>
            Forget
          </Button>
        </>
      )}
    </div>
  ) : null;

  return (
    <ol className="um-steps">
      <Step
        n={1}
        done={paired && !repairing}
        current={stage === 1}
        title="Pair the bridge"
        summary={pairedSummary}
      >
        <p className="um-step__text">Run this in a terminal. It prints a pairing code.</p>
        <CommandBlock value={BRIDGE_COMMANDS.pair} label="Pairing command" />
        <div className="um-step__row">
          <Input
            pill
            type="password"
            autoComplete="off"
            value={draft}
            placeholder="Paste the pairing code"
            aria-label="Pairing code"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save();
            }}
          />
          <Button variant="primary" onClick={save} disabled={!draft.trim()}>
            Pair
          </Button>
          {repairing && (
            <Button variant="ghost" onClick={() => setRepairing(false)}>
              Cancel
            </Button>
          )}
        </div>
      </Step>

      <Step n={2} done={connected} current={stage === 2} title="Add it to your AI app">
        <p className="um-step__text">
          Claude Desktop, Cursor and other MCP apps start the bridge with one command.
        </p>
        <CommandBlock value={BRIDGE_COMMANDS.run} label="Run command" />
        <details className="um-details">
          <summary>Claude Desktop config</summary>
          <CommandBlock value={CLAUDE_CONFIG} label="Claude Desktop config" multiline />
        </details>
      </Step>
    </ol>
  );
}
