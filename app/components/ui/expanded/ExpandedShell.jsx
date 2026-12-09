import { useEffect, useMemo, useState } from "react";
import { List } from '../../../icons';
import { Modal } from "../Modal";
import { Button } from "../Button";
import { WidgetHeaderFull } from "../WidgetHeaderFull";
import { ScrollFade } from "../ScrollFade";
import { BaseSettingsModal } from "../../../widgets/BaseSettingsModal";
import { ExpandedSettingsContext, RailFooter } from "./RailFooter";

/**
 * ExpandedShell: the shared "expanded view" skeleton used by Pocket and
 * Expense (and any future list-heavy widget). It owns the cross-cutting chrome
 * and behaviour so each widget only supplies its own data:
 *
 *   ┌──────────────────────────────────────────────────────┐
 *   │ header (icon · title · count · [Library toggle] · ✕) │
 *   ├──────────┬───────────────────────────────────────────┤
 *   │  rail    │  toolbar (search · add · title · trailing)│
 *   │ (slot)   │  subheader (optional, e.g. a graph)       │
 *   │          │  body (scrollable slot)                   │
 *   └──────────┴───────────────────────────────────────────┘
 *
 * Layout CSS reuses the shared `.pocket-*` classes that Pocket's expanded view
 * originally introduced; they are generic (rail/main split, toolbar, drawer)
 * and already theme + responsive aware, so both widgets share one visual.
 *
 * The rail collapses into a left drawer on small screens via a "Library"
 * toggle in the header; the "/" key focuses the search field.
 *
 * Props:
 *   icon, title, count, onClose, ariaLabel – header content
 *   rail         – ReactNode (optional); the left navigation. Omit it for a
 *                  rail-less layout (the main pane fills the width and the
 *                  mobile "Library" toggle is not rendered)
 *   toolbar      – ReactNode; search + add + title (see SearchToolbar)
 *   subheader    – ReactNode (optional); pinned between toolbar and body
 *   children     – ReactNode; scrollable body content
 *   bodyClassName– extra classes on the scrollable body (e.g. compact density)
 *   footer       – ReactNode (optional); pinned action bar under the body
 *                  (see `.um-expanded-foot` in _ui.scss). When present the
 *                  bottom scroll fade is not drawn over it
 *   className    – extra classes on the dialog shell (e.g. a custom size)
 *   searchRef    – ref to the search input (for "/" focus + initial focus)
 *   libraryLabel – text on the mobile drawer toggle (default "Library")
 *   settings     – { content, title?, width? } (optional); the widget's settings.
 *                  `content` is a node or `(onClose) => node`. The shell owns the
 *                  dialog and exposes it through RailFooter: put `<RailFooter />`
 *                  last in your rail. With no rail, a slim icon-only rail carrying
 *                  just Settings is drawn so every widget finds it in the same place
 */
export function ExpandedShell({
  icon,
  title,
  count,
  onClose,
  ariaLabel,
  rail = null,
  toolbar,
  subheader = null,
  children,
  bodyClassName = "",
  footer = null,
  className = "",
  searchRef,
  libraryLabel = "Library",
  settings = null,
}) {
  const [railOpen, setRailOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsCtx = useMemo(() => (settings ? { open: () => setSettingsOpen(true) } : null), [settings]);

  // "/" focuses search (ignored when already typing).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/") return;
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault();
      searchRef?.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [searchRef]);

  // Focus the search field on open. The shared Modal focuses the first
  // focusable element, which here is the mobile-only Library toggle
  // (display:none on desktop), so initial focus would otherwise fail silently.
  useEffect(() => {
    searchRef?.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeSettings = () => setSettingsOpen(false);
  const soloRail = !rail && settings
    ? (
      <nav className="pocket-rail pocket-rail--solo" aria-label={`${title} settings`}>
        <RailFooter compact />
      </nav>
    )
    : null;

  return (
    <ExpandedSettingsContext.Provider value={settingsCtx}>
      <Modal onClose={onClose} className={`pocket-modal-shell ${className}`.trim()} ariaLabel={ariaLabel}>
        <div className="pocket-modal">
          <WidgetHeaderFull
            className="pocket-modal__head"
            icon={icon}
            title={title}
            count={count}
            leading={
              rail ? (
                <Button variant="ghost" size="sm" className="pocket-library-toggle" onClick={() => setRailOpen(true)}>
                  <List size={13} />
                  {libraryLabel}
                </Button>
              ) : undefined
            }
            onClose={onClose}
          />

          <div className={`pocket-expanded ${railOpen ? "pocket-expanded--rail-open" : ""}`}>
            {rail || soloRail}
            <div className="pocket-main">
              {toolbar}
              {subheader}
              <div className={`pocket-expanded__body ${bodyClassName}`}>{children}</div>
            </div>
          </div>

          {footer}

          {!footer && <ScrollFade />}

          {rail && railOpen && (
            <div className="pocket-rail-backdrop" onClick={() => setRailOpen(false)} aria-hidden="true" />
          )}
        </div>
      </Modal>

      {settings && settingsOpen && (
        <BaseSettingsModal title={settings.title || title} onClose={closeSettings} width={settings.width || "w-96"}>
          {typeof settings.content === "function" ? settings.content(closeSettings) : settings.content}
        </BaseSettingsModal>
      )}
    </ExpandedSettingsContext.Provider>
  );
}
