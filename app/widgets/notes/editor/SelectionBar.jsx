/**
 * The bar on selected text: what kind of line it is, bold and the rest, link.
 *
 * It waits until the mouse is up, so it never runs after the selection. Every
 * button has a key (its tooltip says which) and the kinds of line are also in the
 * Format menu, so nothing here needs a mouse.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { $isCodeNode } from '@lexical/code';
import { $isLinkNode } from '@lexical/link';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getSelection,
  $isRangeSelection,
  BLUR_COMMAND,
  COMMAND_PRIORITY_LOW,
  FORMAT_TEXT_COMMAND,
  KEY_ESCAPE_COMMAND,
  mergeRegister,
} from 'lexical';
import { ActionMenu } from '../../../components/ui/ActionMenu';
import { Button } from '../../../components/ui/Button';
import { Popup } from '../../../components/ui/Popup';
import { TooltipBtn } from '../../../components/ui/TooltipBtn';
import { ChevronDown } from '../../../icons';
import { NOTES_COPY } from '../copy';
import { blockItems } from './blockMenu';
import { $blockOf, $closest, setBlock } from './blocks';
import { MARKS } from './formats';
import { EDIT_LINK_COMMAND } from './LinkPlugin';

const COPY = NOTES_COPY.format;
const TOP_BAR = 52; // a tall selection keeps the bar under the page's own top bar
const HANDLES = 22; // a phone hangs two handles under the selected text
// A finger's own copy and paste menu sits above the text.
const byTouch = () => globalThis.matchMedia?.('(hover: none)').matches ?? false;
const keepFocus = (event) => event.preventDefault();

/** What is selected, or null when there is nothing to format. */
function $look() {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || selection.isCollapsed() || !selection.getTextContent().trim()) return null;
  if ($closest(selection.anchor.getNode(), $isCodeNode) || $closest(selection.focus.getNode(), $isCodeNode)) return null;
  const on = MARKS.filter(({ id }) => id !== 'link' && selection.hasFormat(id)).map(({ id }) => id);
  if ($closest(selection.anchor.getNode(), $isLinkNode)) on.push('link');
  return { on, block: $blockOf(selection) };
}

function selectedBox(root) {
  const selection = globalThis.getSelection();
  if (!selection?.rangeCount || !root?.contains(selection.anchorNode)) return null;
  const box = selection.getRangeAt(0).getBoundingClientRect();
  if (!box.width && !box.height) return null;
  const top = Math.max(box.top, TOP_BAR);
  const bottom = Math.min(box.bottom, innerHeight - TOP_BAR);
  if (bottom < top) return null; // scrolled out of sight
  return { left: box.left, width: box.width, top, bottom: byTouch() ? bottom + HANDLES : bottom };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function SelectionBar() {
  const [editor] = useLexicalComposerContext();
  const [state, setState] = useState(null); // { box, on, block }
  const [menu, setMenu] = useState(null);
  const pressed = useRef(false);
  const blockButton = useRef(null);
  const shown = useRef(false);
  shown.current = !!state;

  const update = useCallback(() => {
    const root = editor.getRootElement();
    const look = !pressed.current && root?.contains(document.activeElement) ? editor.read($look) : null;
    const box = look && selectedBox(root);
    const next = box ? { ...look, box } : null;
    setState((before) => (same(before, next) ? before : next));
  }, [editor]);

  useEffect(() => {
    let frame = 0;
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const down = (event) => {
      if (!editor.getRootElement()?.contains(event.target)) return;
      pressed.current = true;
      soon();
    };
    const up = () => {
      if (!pressed.current) return;
      pressed.current = false;
      soon();
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
    document.addEventListener('scroll', soon, true);
    globalThis.addEventListener('resize', soon);
    const off = mergeRegister(
      editor.registerUpdateListener(soon),
      editor.registerCommand(BLUR_COMMAND, () => { soon(); return false; }, COMMAND_PRIORITY_LOW),
      // Escape puts the bar away first. The next one leaves the note.
      editor.registerCommand(KEY_ESCAPE_COMMAND, (event) => {
        if (!shown.current) return false;
        event.preventDefault();
        event.stopPropagation();
        editor.update(() => {
          const selection = $getSelection();
          if ($isRangeSelection(selection)) selection.anchor.set(selection.focus.key, selection.focus.offset, selection.focus.type);
        });
        return true;
      }, COMMAND_PRIORITY_LOW),
    );
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      document.removeEventListener('scroll', soon, true);
      globalThis.removeEventListener('resize', soon);
      off();
    };
  }, [editor, update]);

  const closeMenu = useCallback(() => setMenu(null), []);
  const press = (id) => {
    if (id === 'link') editor.dispatchCommand(EDIT_LINK_COMMAND, undefined);
    else editor.dispatchCommand(FORMAT_TEXT_COMMAND, id);
  };

  return (
    <>
      {state && (
        <Popup anchor={state.box} preferAbove={!byTouch()} className="note-bar">
          <div role="toolbar" aria-label={COPY.bar} className="note-bar__row" onMouseDown={keepFocus}>
            <Button
              ref={blockButton}
              variant="bare"
              className="note-bar__block"
              aria-haspopup="menu"
              aria-expanded={!!menu}
              onClick={() => setMenu({ box: blockButton.current.getBoundingClientRect(), now: state.block })}
            >
              {state.block === 'mixed' ? COPY.mixed : (COPY.blocks[state.block] ?? COPY.blocks.text).label}
              <ChevronDown size={10} aria-hidden="true" />
            </Button>
            <span className="note-bar__gap" aria-hidden="true" />
            {MARKS.map(({ id, Icon, keys }) => (
              <TooltipBtn
                key={id}
                className="note-bar__btn"
                aria-label={COPY.marks[id]}
                aria-pressed={state.on.includes(id)}
                tooltip={<>{COPY.marks[id]}<span className="note-bar__keys">{keys}</span></>}
                onClick={() => press(id)}
              >
                <Icon size={16} />
              </TooltipBtn>
            ))}
          </div>
        </Popup>
      )}
      {menu && (
        <ActionMenu
          anchor={menu.box}
          items={blockItems({ now: menu.now, withRule: false, onPick: (id) => setBlock(editor, id) })}
          label={COPY.kinds}
          onClose={closeMenu}
          triggerRef={{ current: { focus: () => editor.focus() } }}
        />
      )}
    </>
  );
}
