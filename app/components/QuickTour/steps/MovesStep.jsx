/**
 * Step 5, Moving around: the few interactions worth knowing on day one.
 *
 * The old tour never mentioned how to DO anything: no shortcut, no arrange, no
 * command palette, no right-click save. Those are the "usable interactions" the
 * brief asked the tour to reflect. This step is read-only on purpose (it is a
 * reference, not a decision), so it stays a quiet list with the keys on the right
 * where the eye lands.
 *
 * Every row maps to something that exists in the repo today:
 *   Focus Mode       focusShortcut from app/hooks/useFocusMode.js (Alt+Shift+F / ⌥⇧F);
 *                    the rain toggle sits in the Focus Mode top bar (TopZone.jsx)
 *   Command palette  Cmd/Ctrl+K from app/hooks/useCommandPalette.js
 *   Arrange          the Arrange button in the top-right control cluster
 *   Note Mode        the Note button in the ModeDock
 *   Save to Pocket   the context-menu entry from app/widgets/pocket/contextMenu.js
 *
 * Keep this list to five. More than that stops being a primer. A row marked
 * `extension` stays away on the website and on phones. A phone has no keys, so it
 * reads `hint` instead.
 */
import { Bookmark, Command, GripVertical } from '../../../icons';
import { BullseyeFillIcon } from '../../../assets/svg/BullseyeFillIcon';
import { NoteJournalIcon } from '../../../assets/svg/NoteJournalIcon';
import { focusShortcut } from '../../../hooks/useFocusMode';
import { CURRENT_PLATFORM, PLATFORMS } from '../../../constants/env';
import { isExtension } from '../../../utilities/isExtension';
import { StepHeader } from '../StepHeader';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

const MOVES = [
  {
    Icon: BullseyeFillIcon,
    title: 'Focus Mode',
    text: 'A full-screen clock with nothing else in the way. Rain sounds are one tap away.',
    keys: [focusShortcut],
    hint: 'Top left',
  },
  {
    Icon: Command,
    title: 'Search',
    text: 'Type to find a site, a setting or something to do.',
    keys: [IS_MAC ? '⌘ K' : 'Ctrl K'],
    hint: 'Top right',
  },
  {
    Icon: GripVertical,
    title: 'Arrange',
    text: 'Drag widgets where you want them, or pull an edge to resize.',
    hint: 'Top right',
  },
  {
    Icon: NoteJournalIcon,
    title: 'Note Mode',
    text: 'A quiet page for writing, one tap from your widgets.',
    hint: 'Top left',
  },
  {
    Icon: Bookmark,
    title: 'Save to Pocket',
    text: 'Right-click any page, then choose Save to Pocket.',
    hint: 'Right-click',
    extension: true,
  },
];

export function MovesStep() {
  return (
    <div className="qt2-step">
      <StepHeader title="Moving around" subtitle="Worth knowing on day one." />

      <ul className="qt2-list qt2-list--plain">
        {MOVES.filter((m) => !m.extension || isExtension()).map(({ Icon, title, text, keys, hint }) => (
          <li key={title} className="qt2-move">
            <span className="qt2-move__icon" aria-hidden="true">
              <Icon size={15} />
            </span>
            <span className="qt2-row__text">
              <span className="qt2-row__name">{title}</span>
              <span className="qt2-row__sub">{text}</span>
            </span>
            <span className="qt2-move__keys">
              {keys && CURRENT_PLATFORM !== PLATFORMS.PHONE ? (
                keys.map((k) => (
                  <kbd key={k} className="um-kbd">
                    {k}
                  </kbd>
                ))
              ) : (
                <span className="qt2-move__hint">{hint}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
