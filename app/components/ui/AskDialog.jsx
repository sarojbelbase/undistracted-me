/**
 * AskDialog: the app asks for one thing that happens on another site, like a
 * rating. The usual dialog frame with one link as its main button and one plain
 * way out. It never asks twice in the same dialog.
 *
 * Props:
 *   icon, title, subtitle - as in DialogShell
 *   children - one or two short lines, an `AskLink` for a second way to help
 *   link     - { label, href, onOpen } the main button, opens in a new tab
 *   no       - { label, onClick } the way out
 *   onClose  - Escape, the backdrop and ✕
 */
import { useLayoutEffect, useRef } from 'react';
import { BoxArrowUpRight } from '../../icons';
import { NEW_TAB } from '../../constants/asks';
import { Button } from './Button';
import { DialogBody, DialogShell } from './StepDialog';

const OUT = { target: '_blank', rel: 'noopener noreferrer' };

export function AskDialog({ icon, title, subtitle, children, link, no, onClose }) {
  const out = useRef(null);
  // The way out has the focus: Enter never opens a site nobody asked for.
  useLayoutEffect(() => out.current?.focus({ preventScroll: true }), []);
  return (
    <DialogShell icon={icon} title={title} subtitle={subtitle} onClose={onClose}>
      <DialogBody>{children}</DialogBody>
      <div className="step-dialog__footer">
        <div className="step-dialog__side">
          <Button ref={out} variant="ghost" onClick={no.onClick}>{no.label}</Button>
        </div>
        <div className="step-dialog__side step-dialog__side--end">
          <a className="um-btn um-btn--primary um-btn--md" href={link.href} onClick={link.onOpen} {...OUT}>
            {link.label}
            <BoxArrowUpRight size={12} aria-hidden="true" />
            <span className="um-sr-only"> {NEW_TAB}</span>
          </a>
        </div>
      </div>
    </DialogShell>
  );
}

/** Another way to help, as a row that opens a site. */
export const AskLink = ({ icon, title, text, href }) => (
  <a className="um-choice" href={href} {...OUT}>
    <span className="um-choice__icon" aria-hidden="true">{icon}</span>
    <span className="um-choice__text">
      <span className="w-row-title">{title}</span>
      <span className="w-row-meta">{text}</span>
    </span>
    <BoxArrowUpRight className="um-choice__out" size={12} aria-hidden="true" />
    <span className="um-sr-only"> {NEW_TAB}</span>
  </a>
);
