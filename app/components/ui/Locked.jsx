/**
 * Locked: a control that another setting decides about right now. It stays where it
 * is and keeps its value, greyed out, so people see what there is and that nothing
 * got lost. Pointing at it says why, and a click goes to the setting that
 * decides.
 *
 * Props:
 *   when      locked or not. Not: the children as they are
 *   name      what is locked, for screen readers: "Accent color"
 *   why       one line: what decides, and what to do about it
 *   go        { label, run } the way to the setting that decides (optional)
 *   block     a whole group
 *   className for the box around the children, like settings-stack
 *
 * One see-through button covers the control, so mouse, touch and keyboard find the
 * same thing. Point or tab to it: the hint. Then click, or press Enter: there. On a
 * phone the first tap shows the hint.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight } from '../../icons';
import { SETTINGS_LOCK } from '../../constants/copy';
import { Popup } from './Popup';

const LINGER = 140; // ms, for the way from the control to the hint

export function Locked({ when = true, name, why, go, block = false, className = '', children }) {
  const lock = useRef(null);
  const hint = useRef(null);
  const leaving = useRef(0);
  const [anchor, setAnchor] = useState(null);

  // A group can be taller than the window: its hint opens at the pointer, or at
  // the group's top edge for the keyboard.
  const show = (e) => {
    clearTimeout(leaving.current);
    const box = lock.current?.getBoundingClientRect();
    if (!box) return;
    let at = box;
    if (block) {
      const x = e?.clientX || box.left + box.width / 2;
      const y = e?.clientY || Math.max(0, box.top);
      at = { left: x, right: x, width: 0, top: y, bottom: y, height: 0 };
    }
    setAnchor((shown) => shown ?? at);
  };
  const hide = useCallback(() => {
    clearTimeout(leaving.current);
    setAnchor(null);
  }, []);
  const leave = () => {
    clearTimeout(leaving.current);
    leaving.current = setTimeout(() => setAnchor(null), LINGER);
  };
  useEffect(() => () => clearTimeout(leaving.current), []);

  // Escape closes the hint and not the dialog behind it. So does a tap beside it, and
  // scrolling, which would leave it behind.
  const open = when && anchor !== null;
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      hide();
    };
    const onPress = (e) => {
      if (!lock.current?.contains(e.target) && !hint.current?.contains(e.target)) hide();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('scroll', hide, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPress, true);
      document.removeEventListener('scroll', hide, true);
    };
  }, [open, hide]);

  const follow = () => {
    hide();
    go?.run();
  };
  // A finger points at nothing before it taps, so only a mouse opens it this way.
  const byMouse = (run) => (e) => { if (e.pointerType !== 'touch') run(e); };

  return (
    <div className={`um-locked${block ? ' um-locked--block' : ''}${when ? ' is-on' : ''}`}>
      <div className={`um-locked__what ${className}`.trim()} inert={when}>{children}</div>
      {when && (
        <button
          type="button"
          ref={lock}
          className="um-locked__cover"
          aria-label={[`${name}: ${SETTINGS_LOCK.locked}.`, why, go?.label].filter(Boolean).join(' ')}
          onPointerEnter={byMouse(show)}
          onPointerLeave={byMouse(leave)}
          onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) show(); }}
          onBlur={leave}
          onClick={(e) => (open && go ? follow() : show(e))}
        />
      )}
      {open && (
        <Popup anchor={anchor} className="">
          <div ref={hint} className="um-locked__hint" onPointerEnter={byMouse(show)} onPointerLeave={byMouse(leave)}>
            <p>{why}</p>
            {/* The cover does the same for the keyboard. */}
            {go && (
              <button type="button" tabIndex={-1} className="um-locked__go" onClick={follow}>
                {go.label} <ArrowRight size={11} aria-hidden="true" />
              </button>
            )}
          </div>
        </Popup>
      )}
    </div>
  );
}
