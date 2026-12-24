/**
 * Signs become what they stand for while you type: `# ` a heading, `**a**` bold.
 * Lexical does it, but not inside a web address: https://a.com/_b_ keeps its signs.
 */
import { useEffect } from 'react';
import { registerMarkdownShortcuts } from '@lexical/markdown';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getSelection, $isElementNode, $isRangeSelection, $isTextNode } from 'lexical';
import { TRANSFORMERS } from './markdown';

/** The text of the line up to the caret. */
function $textBefore(point) {
  const node = point.getNode();
  if (!$isTextNode(node)) return '';
  let text = node.getTextContent().slice(0, point.offset);
  for (let at = node; at && !($isElementNode(at) && !at.isInline()); at = at.getParent()) {
    text = at.getPreviousSiblings().map((n) => n.getTextContent()).join('') + text;
  }
  return text;
}

/**
 * Was the sign just typed a part of an address? Only if the address has its pair, as in
 * /_b_. In `**https://a.com**` and `**see https://a.com**` it closes what was opened before.
 */
export function isSignInAddress(before) {
  const word = /\S*$/.exec(before)[0];
  const [sign, one] = /([*_~=+])\1*$/.exec(word) ?? [];
  const start = word.search(/https?:\/\/|www\./i);
  return !!sign && start >= 0 && word[start - 1] !== one && word.slice(start, -sign.length).includes(sign);
}

function $typesAddress() {
  const selection = $getSelection();
  return $isRangeSelection(selection) && selection.isCollapsed() && isSignInAddress($textBefore(selection.anchor));
}

export function ShortcutsPlugin() {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    // Lexical has no switch for this, so it is not told of such a change.
    const listen = (listener) => editor.registerUpdateListener((change) => {
      if (!change.editorState.read($typesAddress)) listener(change);
    });
    return registerMarkdownShortcuts(new Proxy(editor, {
      get(target, name) {
        if (name === 'registerUpdateListener') return listen;
        const value = target[name];
        return typeof value === 'function' ? value.bind(target) : value;
      },
    }), TRANSFORMERS);
  }, [editor]);
  return null;
}
