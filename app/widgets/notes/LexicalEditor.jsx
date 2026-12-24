/**
 * The full-screen note editor.
 *
 * `value` is read once: switching notes mounts a new editor (the parent's `key`).
 * `onChange` gets the note as text, and only when it really changed, so looking at
 * a note never writes it. How text and editor map to each other: editor/markdown.js.
 */
import {
  forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState,
} from 'react';
// The editor's styles come with its own lazy chunk, not with the dashboard.
import '../../styles/_lexical.scss';

import { CheckListPlugin } from '@lexical/react/LexicalCheckListPlugin';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import {
  $getRoot, $getSelection, $isParagraphNode, $isRangeSelection,
  DELETE_CHARACTER_COMMAND, INSERT_PARAGRAPH_COMMAND, SKIP_SCROLL_INTO_VIEW_TAG,
} from 'lexical';
import { ClipboardPlugin } from './editor/ClipboardPlugin';
import { KeysPlugin } from './editor/KeysPlugin';
import { LinkPlugin } from './editor/LinkPlugin';
import { SelectionBar } from './editor/SelectionBar';
import { ShortcutsPlugin } from './editor/ShortcutsPlugin';
import { $blockOf, setBlock } from './editor/blocks';
import { $nodesOf, $readNote, $writeNote, NODES } from './editor/markdown';
import { theme } from './editor/theme';

const onLexError = (err) => console.warn('[LexicalEditor]', err);
const NoBoundary = ({ children }) => children;
const nothing = () => {};

/** Undo goes back to the note as it was opened. By itself Lexical starts to remember one change later. */
function UndoPlugin() {
  const [editor] = useLexicalComposerContext();
  const [history] = useState(() => ({ current: null, undoStack: [], redoStack: [] }));
  useLayoutEffect(() => {
    editor.read(nothing); // puts the note in, the state is empty until then
    history.current ??= { editor, editorState: editor.getEditorState() };
  }, [editor, history]);
  return <HistoryPlugin externalHistoryState={history} />;
}

/** What the page around the editor can ask of it. */
function Handle({ handle, onReady }) {
  const [editor] = useLexicalComposerContext();
  useImperativeHandle(handle, () => ({
    focus: () => editor.focus(),
    /** Behind the last word, with the page where it is: a long note opens at its top. */
    focusEnd: () => {
      editor.update(() => { $getRoot().selectEnd(); }, { tag: SKIP_SCROLL_INTO_VIEW_TAG });
      editor.getRootElement().focus({ preventScroll: true });
    },
    focusStart: () => {
      editor.update(() => { $getRoot().selectStart(); });
      editor.focus();
    },
    /** Focus with the caret at a point of the screen. */
    focusAt: (x, y) => {
      const root = editor.getRootElement();
      const spot = document.caretPositionFromPoint?.(x, y);
      const range = spot ? null : document.caretRangeFromPoint?.(x, y);
      const [node, offset] = spot ? [spot.offsetNode, spot.offset] : [range?.startContainer, range?.startOffset];
      if (!node || !root.contains(node)) {
        editor.focus();
        return;
      }
      root.focus({ preventScroll: true });
      globalThis.getSelection().collapse(node, offset);
    },
    /** Keys pressed before the editor was there, one by one, so `- ` makes a list as always. */
    type: (keys) => {
      editor.read(nothing); // the focus is a change of its own, or undo would skip the first key
      for (const key of keys) {
        editor.update(() => {
          if (key === 'Enter') editor.dispatchCommand(INSERT_PARAGRAPH_COMMAND, undefined);
          else if (key === 'Backspace') editor.dispatchCommand(DELETE_CHARACTER_COMMAND, true);
          else $getSelection()?.insertText(key);
        }, { discrete: true });
      }
    },
    /** Put text above what is there, with the caret behind it. */
    insertTop: (text) => {
      editor.update(() => {
        const first = $getRoot().getFirstChild();
        const nodes = $nodesOf(text);
        if (!first || !nodes.length) return;
        for (const node of nodes) first.insertBefore(node);
        if ($isParagraphNode(first) && first.isEmpty()) first.remove();
        nodes.at(-1).selectEnd();
      });
      editor.focus();
    },
    block: () => editor.read(() => $blockOf()),
    setBlock: (kind) => {
      editor.update(() => { if (!$isRangeSelection($getSelection())) $getRoot().selectEnd(); }, { discrete: true });
      setBlock(editor, kind);
      editor.focus();
    },
  }), [editor]);
  // After every plugin above has registered: undo has to see the first key.
  useEffect(() => { onReady?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Tells of a change, and only of one: looking at a note or moving the caret is none. */
function ChangePlugin({ stored, onChange }) {
  const [editor] = useLexicalComposerContext();
  const [start] = useState(stored);
  const first = useRef(null); // `start` the way the editor writes it
  const last = useRef(null);
  useLayoutEffect(() => {
    first.current ??= editor.read($writeNote);
    last.current ??= first.current;
  }, [editor]);
  const tell = useCallback((state) => {
    const text = editor.read(state, $writeNote);
    if (text === last.current) return;
    last.current = text;
    // Undone all the way is what was stored, to the letter.
    onChange?.(text === first.current ? start : text);
  }, [editor, onChange, start]);
  return <OnChangePlugin onChange={tell} ignoreSelectionChange />;
}

/**
 * @param {object} props
 *   value        the note's text, read once
 *   onChange     (text) => void
 *   placeholder  what an empty note says
 *   label        its accessible name
 *   className    of the writing area
 *   onReady      () => void; the note is in and can take focus
 *   onLeaveTop   () => void; the caret goes up from the first line
 */
const LexicalEditor = forwardRef(function LexicalEditor(
  { value, onChange, placeholder, label, className, onReady, onLeaveTop = nothing },
  ref,
) {
  // The first text is part of the start state, so undo cannot go behind it.
  const [config] = useState(() => ({
    namespace: 'notes',
    theme,
    nodes: NODES,
    onError: onLexError,
    editorState: () => $readNote(value),
  }));
  return (
    <LexicalComposer initialConfig={config}>
      <div className="notes-lexical-shell">
        <RichTextPlugin
          contentEditable={(
            <ContentEditable
              className={className}
              dir="ltr"
              aria-label={label}
              aria-placeholder={placeholder}
              placeholder={<div className={`lex-placeholder ${className ?? ''}`} aria-hidden="true">{placeholder}</div>}
            />
          )}
          ErrorBoundary={NoBoundary}
        />
        <ListPlugin hasStrictIndent />
        <CheckListPlugin disableTakeFocusOnClick />
        <LinkPlugin />
        <UndoPlugin />
        <ShortcutsPlugin />
        <ClipboardPlugin />
        <KeysPlugin onLeaveTop={onLeaveTop} />
        <SelectionBar />
        <ChangePlugin stored={value ?? ''} onChange={onChange} />
        <Handle handle={ref} onReady={onReady} />
      </div>
    </LexicalComposer>
  );
});

export default LexicalEditor;
