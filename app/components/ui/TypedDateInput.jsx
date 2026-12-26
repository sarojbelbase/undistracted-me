/**
 * TypedDateInput: the text field at the top of a date or time picker. "Dec 12th 5am"
 * or "4.45pm" fills the field and the calendar while it is written.
 *
 * Props:
 *   want      what is asked for: 'date' | 'time' | 'datetime' | 'day'
 *   seed      what was already typed or pasted on the field itself
 *   clock24, past  see utilities/typedDate.js
 *   onRead    (found) => void
 *   onUnread  () => void: nothing can be read, so put back what was there
 *   onDone    () => void: Enter or Tab
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TYPED_DATE } from '../../constants/copy';
import { readTyped } from '../../utilities/typedDate';
import { Input } from './Input';

export const TypedDateInput = ({ want, seed = '', clock24, past, onRead, onUnread, onDone }) => {
  const [text, setText] = useState(seed);
  const [unread, setUnread] = useState(false);
  const field = useRef(null);

  const read = (value) => {
    const found = readTyped(value, { want, clock24, past });
    if (found) onRead(found);
    else onUnread();
    // Not while the first letters are being written.
    setUnread(!found && value.trim().length > 2);
  };

  useLayoutEffect(() => {
    if (!seed) return;
    const el = field.current;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  useEffect(() => { if (seed) read(seed); }, []);

  return (
    <div className="um-typed">
      <Input
        ref={field}
        unstyled
        type="text"
        className="um-typed__input"
        value={text}
        autoComplete="off"
        spellCheck={false}
        aria-label={TYPED_DATE.aria[want]}
        placeholder={TYPED_DATE.placeholder[want]}
        onChange={(e) => { setText(e.target.value); read(e.target.value); }}
        onKeyDown={(e) => {
          if (e.nativeEvent?.isComposing || (e.key !== 'Enter' && e.key !== 'Tab')) return;
          // The dialog behind must not save on this Enter.
          e.preventDefault();
          e.stopPropagation();
          onDone();
        }}
      />
      <p className="um-typed__note" role="status">{unread ? TYPED_DATE.unread[want] : ''}</p>
    </div>
  );
};
