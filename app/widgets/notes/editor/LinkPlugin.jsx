/**
 * Links in a note: the dialog that adds or changes one, a click that opens one and
 * addresses that become links by themselves while the note keeps them as plain text.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { $createLinkNode, $isAutoLinkNode, $isLinkNode, $toggleLink, AutoLinkNode } from '@lexical/link';
import { AutoLinkPlugin } from '@lexical/react/LexicalAutoLinkPlugin';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { LinkPlugin as LexicalLinkPlugin } from '@lexical/react/LexicalLinkPlugin';
import {
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $isTextNode,
  $setSelection,
  COMMAND_PRIORITY_NORMAL,
  createCommand,
  KEY_DOWN_COMMAND,
  mergeRegister,
} from 'lexical';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { SettingsField } from '../../../components/ui/SettingsSection';
import { StepDialog } from '../../../components/ui/StepDialog';
import { Link45deg } from '../../../icons';
import { NOTES_COPY } from '../copy';
import { cleanAddress, findAddress, isAddress } from './address';
import { $closest } from './blocks';
import { isMod } from './keys';

/** Opens the dialog for the link at the caret, or for a new one. */
export const EDIT_LINK_COMMAND = createCommand('EDIT_LINK_COMMAND');

const ABOVE_THE_NOTE = 300; // .notes-fullscreen is 200
const COPY = NOTES_COPY.link;

const MATCHERS = [(text) => {
  const found = findAddress(text);
  return found && { index: found.index, length: found.text.length, text: found.text, url: found.url };
}];

/** What the dialog starts from: the link under the caret or the selected text. */
function $linkAt() {
  const selection = $getSelection();
  const at = $isRangeSelection(selection) ? selection : null;
  const node = at && $closest(at.anchor.getNode(), $isLinkNode);
  // Words that run out of a link are new text for a link, not that link.
  if (node && node.is($closest(at.focus.getNode(), $isLinkNode))) {
    return {
      key: node.getKey(), url: $isAutoLinkNode(node) ? node.getTextContent() : node.getURL(), text: node.getTextContent(),
    };
  }
  const blocks = new Set(at?.getNodes().map((n) => n.getTopLevelElement()?.getKey()));
  return {
    key: null,
    url: '',
    text: at?.getTextContent() ?? '',
    severalLines: blocks.size > 1 || /\n/.test(at?.getTextContent() ?? ''),
    selection: at?.clone() ?? null,
  };
}

/** An address is one word, so it is bold as a whole or not at all: https://a.com/**b** opens nothing. */
function $oneFormat(link) {
  const texts = link.getAllTextNodes();
  const format = texts.reduce((all, text) => all | text.getFormat(), 0);
  for (const text of texts) if (text.getFormat() !== format) text.setFormat(format);
}

function $removeLink(link) {
  for (const child of link.getChildren()) link.insertBefore(child);
  link.remove();
}

/** Write the answer of the dialog into the note. Without an address the link goes, its text stays. */
function $saveLink(from, url, typed) {
  const text = typed.trim() || from.text || url;
  const old = from.key && $getNodeByKey(from.key);
  if ($isLinkNode(old)) {
    if (!url) {
      old.selectEnd();
      $removeLink(old);
      return;
    }
    const first = old.getFirstDescendant();
    const link = $createLinkNode(url);
    if (text === from.text) link.append(...old.getChildren());
    else link.append($createTextNode(text).setFormat($isTextNode(first) ? first.getFormat() : 0));
    old.replace(link);
    link.selectEnd();
    return;
  }
  if (from.selection) $setSelection(from.selection.clone());
  else $getRoot().selectEnd();
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !url) return;
  if (!selection.isCollapsed() && text === from.text) {
    $toggleLink(null); // cuts a link that is only partly selected, its other words keep their address
    $toggleLink(url);
    return;
  }
  const link = $createLinkNode(url);
  link.append($createTextNode(text).setFormat(selection.format));
  selection.insertNodes([link]);
  link.selectEnd();
}

function LinkDialog({ from, onSave, onClose }) {
  const [address, setAddress] = useState(from.url);
  const [text, setText] = useState(from.text);
  const [wrong, setWrong] = useState(false);
  const save = () => {
    const url = cleanAddress(address);
    if (url) onSave(url, text);
    else setWrong(true);
  };
  return (
    <StepDialog
      icon={<Link45deg size={15} color="var(--w-accent-fg)" />}
      title={from.key ? COPY.edit : COPY.add}
      submit={from.key ? COPY.save : COPY.add}
      valid={address.trim() !== ''}
      onSubmit={save}
      onClose={onClose}
      zIndex={ABOVE_THE_NOTE}
      extra={from.key ? <Button variant="ghost" onClick={() => onSave('', from.text)}>{COPY.remove}</Button> : null}
    >
      <SettingsField label={COPY.address}>
        <Input
          pill
          autoFocus
          type="text"
          inputMode="url"
          autoCapitalize="off"
          spellCheck={false}
          value={address}
          placeholder={COPY.addressPlaceholder}
          aria-label={COPY.address}
          aria-invalid={wrong}
          aria-describedby={wrong ? 'note-link-wrong' : undefined}
          onChange={(e) => { setAddress(e.target.value); setWrong(false); }}
        />
        {wrong && <span id="note-link-wrong" role="alert" className="settings-row__error">{COPY.wrong}</span>}
      </SettingsField>
      {!from.severalLines && (
        <SettingsField label={COPY.text}>
          <Input
            pill
            type="text"
            value={text}
            placeholder={COPY.textPlaceholder}
            aria-label={COPY.text}
            onChange={(e) => setText(e.target.value)}
          />
        </SettingsField>
      )}
    </StepDialog>
  );
}

export function LinkPlugin() {
  const [editor] = useLexicalComposerContext();
  const [from, setFrom] = useState(null);
  const after = useRef(null); // what to do once the dialog has given the focus back

  const open = useCallback(() => setFrom(editor.read($linkAt)), [editor]);

  useEffect(() => mergeRegister(
    editor.registerNodeTransform(AutoLinkNode, $oneFormat),
    editor.registerCommand(EDIT_LINK_COMMAND, () => { open(); return true; }, COMMAND_PRIORITY_NORMAL),
    // Ctrl+K searches in the browser, so it is Ctrl+Shift+K, like Slack and Docs.
    editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
      if (!isMod(event) || !event.shiftKey || event.key.toLowerCase() !== 'k') return false;
      event.preventDefault();
      open();
      return true;
    }, COMMAND_PRIORITY_NORMAL),
  ), [editor, open]);

  useEffect(() => {
    const onClick = (event) => {
      const anchor = event.target.closest?.('a[href]');
      if (!anchor) return;
      event.preventDefault();
      // Selecting the words of a link is not opening it.
      if (!globalThis.getSelection()?.isCollapsed) return;
      const url = cleanAddress(anchor.getAttribute('href'));
      if (url) globalThis.open(url, '_blank', 'noopener,noreferrer');
    };
    return editor.registerRootListener((root, before) => {
      before?.removeEventListener('click', onClick);
      root?.addEventListener('click', onClick);
    });
  }, [editor]);

  // The dialog puts the focus back where it was when it goes, which moves the caret.
  // So the note is changed after that.
  useEffect(() => {
    if (from || !after.current) return;
    const run = after.current;
    after.current = null;
    editor.update(run, { discrete: true });
    editor.focus();
  }, [from, editor]);

  const leave = (then) => {
    after.current = then;
    setFrom(null);
  };

  return (
    <>
      <LexicalLinkPlugin validateUrl={isAddress} />
      <AutoLinkPlugin matchers={MATCHERS} />
      {from && (
        <LinkDialog
          from={from}
          onSave={(url, text) => leave(() => $saveLink(from, url, text))}
          onClose={() => leave(() => { if (from.selection) $setSelection(from.selection.clone()); })}
        />
      )}
    </>
  );
}
