import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check2, ChevronDown } from '../../icons';
import { Popup } from "./Popup";
import { useSettingsStore } from "../../store";
import { BUTTONS } from "../../constants/copy";
import {
  CANVAS_INPUT_BG,
  CANVAS_INPUT_BORDER,
  CANVAS_INPUT_TEXT,
  CANVAS_INPUT_ICON,
} from "../../theme/canvas";

/**
 * Select: the themed dropdown primitive. A fully custom menu (not the native
 * OS options list), styled to match `Input`'s pill wrapper so selects and text
 * inputs are visually interchangeable in settings panels and dialogs.
 *
 * The trigger is a glass/flat-aware pill (CANVAS_INPUT_* tokens) that opens a
 * Popup menu of clickable options; the selected value carries an accent check.
 * Closes on outside click (transparent backdrop), Escape (capture-phase, before
 * any enclosing Modal's own handler), or selection.
 *
 * Props:
 *   options    : [{ value, label, color? }]; `color` renders a small swatch dot
 *   value      : currently selected value
 *   onChange   : (value) => void
 *   placeholder: label shown when nothing matches `value` (default "Select…")
 *   ariaLabel  : accessible name for the trigger + listbox
 *   icon       : leading icon element
 *   disabled   : disable the trigger
 *   wrapperStyle- extra styles for the pill trigger
 *   searchable : show a filter field above the list. Defaults to on when there
 *                are more than SEARCH_THRESHOLD options (e.g. currencies)
 *   limit      : a long list opens with this many options and "Show all" under
 *                them. Put the likely ones first; a search looks through all
 *
 * An option may carry `short`, said on the closed trigger instead of `label`.
 *
 * Keyboard: Enter / Space / ArrowDown on the trigger opens the list on the
 * selected option; ArrowUp / ArrowDown / Home / End move, typing jumps to the
 * next label that starts with the letters, Enter picks, Escape closes and
 * returns focus to the trigger. The list scrolls instead of outgrowing the
 * viewport.
 */
const SEARCH_THRESHOLD = 10;

export function Select({
  options = [],
  value,
  onChange,
  placeholder = "Select…",
  ariaLabel,
  icon,
  disabled = false,
  wrapperStyle,
  searchable,
  limit,
}) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const triggerRef = useRef(null);
  const listRef = useRef(null);
  const searchRef = useRef(null);
  const moreRef = useRef(null);
  const typeRef = useRef({ text: "", at: 0 });

  const mode = useSettingsStore((s) => s.mode);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const isDarkMode =
    mode === "dark" ||
    (mode === "auto" && document.documentElement.dataset.mode === "dark");
  const isGlass = cardStyle === 'glass';
  const isComic = cardStyle === "comic";
  const wrapBg = CANVAS_INPUT_BG(isDarkMode, isGlass);
  const wrapBorder = CANVAS_INPUT_BORDER(isDarkMode, isGlass, isComic);
  const textColor = CANVAS_INPUT_TEXT(isDarkMode);
  const iconColor = CANVAS_INPUT_ICON(isDarkMode);

  const selected = options.find((o) => o.value === value);
  const label = selected?.short ?? selected?.label ?? placeholder;

  const showSearch = searchable ?? options.length > SEARCH_THRESHOLD;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) return options.filter((o) => String(o.label).toLowerCase().includes(q));
    return limit && !all ? options.slice(0, limit) : options;
  }, [options, query, limit, all]);
  const hasMore = !query.trim() && shown.length < options.length;

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    setQuery("");
    setAll(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  const items = () => Array.from(listRef.current?.querySelectorAll('[role="option"]') ?? []);

  const showAll = () => {
    setAll(true);
    setAnchor(triggerRef.current.getBoundingClientRect()); // the taller list finds its place again
  };

  // The button that was pressed is gone: go on from the first new option.
  useEffect(() => {
    if (all) items()[limit]?.focus();
  }, [all]); // eslint-disable-line react-hooks/exhaustive-deps

  // On open, put focus on the selected option (or the search field) and bring
  // the selection into view.
  useEffect(() => {
    if (!open) return;
    if (showSearch) {
      searchRef.current?.focus();
    } else {
      const els = items();
      (els.find((el) => el.getAttribute("aria-selected") === "true") ?? els[0])?.focus();
    }
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onListKeyDown = (e) => {
    const els = items();
    const i = els.indexOf(document.activeElement);
    const go = (n) => {
      e.preventDefault();
      els[Math.max(0, Math.min(els.length - 1, n))]?.focus();
    };
    if (e.key === "ArrowDown" && hasMore && i === els.length - 1) {
      e.preventDefault();
      moreRef.current?.focus();
    } else if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") {
      if (i <= 0 && showSearch) { e.preventDefault(); searchRef.current?.focus(); } else go(i - 1);
    }
    else if (e.key === "Home" && i !== -1) go(0);
    else if (e.key === "End" && i !== -1) go(els.length - 1);
    else if (e.key === "Tab") close(true);
    else if (!showSearch && e.key.length === 1 && e.key !== " " && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // Type-ahead on short lists: letters typed within 700ms build a prefix.
      const t = typeRef.current;
      const now = Date.now();
      t.text = now - t.at > 700 ? e.key.toLowerCase() : t.text + e.key.toLowerCase();
      t.at = now;
      const hit = shown.findIndex((o) => String(o.label).toLowerCase().startsWith(t.text));
      if (hit !== -1) go(hit);
    }
  };

  const toggle = useCallback(() => {
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) setAnchor(rect);
    setOpen(true);
  }, [open, disabled]);

  // Capture-phase Escape closes the menu before any enclosing Modal's handler.
  // Bound with the paint, as in ActionMenu.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, close]);

  const pick = (v) => {
    onChange?.(v);
    close();
  };

  const onTriggerKeyDown = (e) => {
    if (disabled || open) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      toggle();
    }
  };

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={toggle}
        onKeyDown={onTriggerKeyDown}
        className="um-select"
        style={{
          display: "flex",
          alignItems: "center",
          gap: icon ? "4px" : "6px",
          width: "100%",
          boxSizing: "border-box",
          borderRadius: "12px",
          padding: "0 12px",
          height: "36px",
          appearance: "none",
          WebkitAppearance: "none",
          font: "inherit",
          backgroundColor: wrapBg,
          border: wrapBorder,
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.5 : 1,
          textAlign: "left",
          ...wrapperStyle,
        }}
      >
        {icon && (
          <span style={{ flexShrink: 0, color: iconColor, lineHeight: 0 }}>
            {icon}
          </span>
        )}
        <span
          style={{
            flex: 1,
            minWidth: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            color: textColor,
            fontSize: "12px",
            fontWeight: 500,
          }}
        >
          {label}
        </span>
        <ChevronDown
          size={12}
          style={{
            flexShrink: 0,
            color: iconColor,
            transform: open ? "rotate(180deg)" : "none",
            transition: "transform 150ms ease",
          }}
        />
      </button>

      {open && anchor && (
        <>
          {createPortal(
            <div
              aria-hidden="true"
              className="fixed inset-0"
              style={{ zIndex: 9998 }}
              onClick={() => close(false)}
            />,
            document.body,
          )}
          <Popup anchor={anchor} className="p-1">
            <div className="um-menu" style={{ minWidth: Math.max(anchor.width, 168) }}>
              {showSearch && (
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      items()[0]?.focus();
                    } else if (e.key === "Enter" && shown.length > 0) {
                      e.preventDefault();
                      pick(shown[0].value);
                    } else if (e.key === "Tab") close(true);
                  }}
                  placeholder="Search…"
                  aria-label={`Search ${ariaLabel ?? "options"}`}
                  className="um-select__search"
                />
              )}
              <div
                ref={listRef}
                role="listbox"
                aria-label={ariaLabel}
                className="um-menu um-select__list"
                onKeyDown={onListKeyDown}
              >
                {shown.map((o) => {
                  const isSel = o.value === value;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      className="um-menu__item"
                      onClick={() => pick(o.value)}
                    >
                      {o.color != null && (
                        <span
                          aria-hidden="true"
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 3,
                            background: o.color,
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <span className="um-menu__label-text">{o.label}</span>
                      {isSel && (
                        <Check2 size={13} style={{ color: "var(--w-accent)" }} />
                      )}
                    </button>
                  );
                })}
                {shown.length === 0 && (
                  <div
                    className="px-2 py-1.5"
                    style={{ color: "var(--w-ink-4)", fontSize: "0.75rem" }}
                  >
                    {options.length === 0 ? "Nothing to select" : "No matches"}
                  </div>
                )}
              </div>
              {hasMore && (
                <button
                  ref={moreRef}
                  type="button"
                  className="um-menu__item um-select__more"
                  onClick={showAll}
                  onKeyDown={(e) => {
                    if (e.key === "Tab") close(true);
                    if (e.key !== "ArrowUp") return;
                    e.preventDefault();
                    items().at(-1)?.focus();
                  }}
                >
                  {BUTTONS.showAll}
                </button>
              )}
            </div>
          </Popup>
        </>
      )}
    </>
  );
}
