/**
 * SetupDialog: connect an AI app, in the two steps it takes.
 *
 *   1  Pair the bridge   run a command, paste the code it shows
 *   2  Your AI app       what to add to Claude Desktop, Cursor or another one
 *
 * The code is stored as soon as it is paired, so closing half way loses nothing.
 *
 * Props:
 *   paired  a code is stored
 *   onPair  (token: string) => void
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowRepeat, CheckCircleFill, Clipboard, ClipboardCheck } from '../../../icons';
import { SparkIcon } from '../../../assets/svg/SparkIcon';
import { Button } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { Input } from '../../ui/Input';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { SettingsField } from '../../ui/SettingsSection';
import { StepDialog } from '../../ui/StepDialog';
import { ai } from '../copy/ai';
import { BRIDGE_COMMANDS, CLAUDE_CONFIG } from './mcpCopy';

const { copy, setup } = ai.text;

/** Something to paste elsewhere, with a Copy button. */
function CommandBlock({ value, label, multiline = false }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onCopy = async () => {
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
      <IconButton label={copied ? copy.done : copy.aria(label.toLowerCase())} size="sm" onClick={onCopy}>
        {copied ? <ClipboardCheck size={13} /> : <Clipboard size={13} />}
      </IconButton>
    </div>
  );
}

function PairStep({ paired, onPair, onAgain }) {
  const [draft, setDraft] = useState('');
  const code = draft.trim();
  const pair = () => { if (code) onPair(code); };
  return (
    <>
      <SettingsField label={setup.pair.run}>
        <CommandBlock value={BRIDGE_COMMANDS.pair} label={setup.pair.command} />
      </SettingsField>
      <SettingsField label={setup.pair.code}>
        {paired ? (
          <div className="ai-paired" role="status">
            <CheckCircleFill size={14} aria-hidden="true" />
            <span>{setup.pair.paired}</span>
            <Button variant="ghost" size="sm" onClick={onAgain}>
              <ArrowRepeat size={12} aria-hidden="true" /> {setup.pair.again}
            </Button>
          </div>
        ) : (
          <div className="ai-code">
            <Input
              pill
              type="password"
              autoComplete="off"
              value={draft}
              placeholder={setup.pair.placeholder}
              aria-label={setup.pair.code}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') pair(); }}
            />
            <Button variant="secondary" onClick={pair} disabled={!code}>{setup.pair.action}</Button>
          </div>
        )}
      </SettingsField>
    </>
  );
}

function AppStep() {
  const [app, setApp] = useState('claude');
  return (
    <>
      <SegmentedControl options={setup.app.options} value={app} onChange={setApp} size="md" ariaLabel={setup.app.label} />
      <SettingsField label={setup.app.how[app]}>
        {app === 'claude'
          ? <CommandBlock value={CLAUDE_CONFIG} label={setup.app.config} multiline />
          : <CommandBlock value={BRIDGE_COMMANDS.run} label={setup.app.command} />}
      </SettingsField>
    </>
  );
}

export function SetupDialog({ paired, onPair, onClose }) {
  // Pairing again asks for a new code, the old one works until then.
  const [again, setAgain] = useState(false);
  const done = paired && !again;
  return (
    <StepDialog
      icon={<SparkIcon size={15} color="var(--w-accent-fg)" />}
      title={setup.title}
      steps={[
        {
          id: 'pair',
          label: setup.pair.title,
          hint: setup.pair.hint,
          valid: done,
          content: (
            <PairStep
              paired={done}
              onAgain={() => setAgain(true)}
              onPair={(token) => {
                onPair(token);
                setAgain(false);
              }}
            />
          ),
        },
        { id: 'app', label: setup.app.label, hint: setup.app.hint, content: <AppStep /> },
      ]}
      onClose={onClose}
    />
  );
}
