import {
  useState,
  useRef,
  useContext,
  useCallback,
  forwardRef,
} from "react";
import { GearFill, Trash3Fill } from '../icons';
import { FilesFillIcon } from "../assets/svg/FilesFillIcon";
import { BaseSettingsModal } from "./BaseSettingsModal";
import { ConfirmButton } from "../components/ui/ConfirmButton";
import { ActionMenu } from "../components/ui/ActionMenu";
import { WidgetActionsContext } from "./WidgetActionsContext";
import { useWidgetSize } from "./WidgetSizeContext";
import { Button } from '../components/ui/Button';
import { PenOutline } from '../pen/PenOutline';
import { useSettingsStore } from '../store';
import { RetroColorItem } from './RetroColorItem';
import { useRetroCard } from './useRetroCard';
import { RETRO_WHITE } from '../theme/retro';
import { useLongPress } from '../hooks/useLongPress';

/** A hold on these belongs to them: text to select, or a menu of their own. */
const OWN_HOLD = 'input, textarea, select, [contenteditable="true"], [data-hold]';

/**
 * Base card wrapper for all widgets.
 *
 * Props:
 *  - settingsContent: JSX or (onClose) => JSX rendered inside the settings modal.
 *    When provided, a ⋯ button appears on hover that opens the modal.
 *    When a function, it receives `onClose` so the content can auto-close
 *    (e.g. stock selector closes after picking a symbol).
 *  - settingsTitle: Title shown in the modal header. Defaults to "Settings".
 *  - onRemove: Called when user picks "Remove" from the context menu.
 *  - preload: () => void, called on hover or focus of the ⋯ button so a lazy
 *    settings panel (see `lazyPanel`) is fetched before the click.
 *  - retroName: tells several widgets of one type apart in the Retro style, so that
 *    each has a color of its own: a bookmark's address.
 *  - children: the content, or ({ openSettings }) => content for a card that asks for
 *    something its settings hold, like a place.
 *  - ref: forwarded to the outer wrapper div (for ResizeObserver / sizing).
 *
 * The ⋯ context menu is the shared `ActionMenu` primitive. A finger opens it by
 * holding the card: the button does not show on a touch screen.
 */
export const BaseWidget = forwardRef(
  (
    {
      children,
      className = "",
      onRemove = null,
      settingsContent = null,
      settingsTitle = "Settings",
      cardStyle = {},
      preload = null,
      retroName,
    },
    ref,
  ) => {
    // Size in cells + tier, exposed as data attributes so widget stylesheets can
    // adapt without each widget measuring itself.
    const { cols, rows, tier } = useWidgetSize();
    const paper = useSettingsStore((s) => s.cardStyle === "paper");
    const [menuAnchor, setMenuAnchor] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);

    // Per-widget-instance actions (duplicate) provided by WidgetGrid.
    // Absent (null defaults) when BaseWidget renders outside a grid context.
    const actions = useContext(WidgetActionsContext);
    const hasDuplicate = !!(actions && actions.duplicate);
    const retro = useRetroCard(actions, retroName);
    // Stable close callback so the Modal's Escape-key listener doesn't re-register
    // on every widget render (clock widgets re-render once a second).
    const closeModal = useCallback(() => {
      setModalOpen(false);
    }, []);

    const openSettings = useCallback(() => setModalOpen(true), []);

    const btnRef = useRef(null);

    // Build the ⋯ menu items.
    const menuItems = [];
    if (settingsContent) {
      menuItems.push({
        label: "Settings",
        icon: <GearFill size={14} aria-hidden="true" />,
        onSelect: openSettings,
      });
    }
    if (hasDuplicate) {
      menuItems.push({
        label: "Duplicate",
        icon: <FilesFillIcon size={14} />,
        onSelect: () => actions.duplicate(),
      });
    }
    if (retro && actions.id) {
      menuItems.push({ content: <RetroColorItem id={actions.id} /> });
    }
    if (onRemove) {
      menuItems.push({
        content: (
          <ConfirmButton
            role="menuitem"
            label="Remove widget"
            onConfirm={() => onRemove()}
            className="um-menu__item"
            style={{ justifyContent: "flex-start", width: "100%", gap: 8 }}
          >
            <span className="um-menu__icon">
              <Trash3Fill size={14} aria-hidden="true" />
            </span>
            <span className="um-menu__label-text">Remove</span>
          </ConfirmButton>
        ),
      });
    }

    const hasMenu = menuItems.length > 0;

    const hold = useLongPress((e) => {
      e.preventDefault();
      preload?.();
      setMenuAnchor(btnRef.current?.getBoundingClientRect() ?? null);
    });
    const finger = useRef(false);
    const holds = hasMenu ? {
      ...hold,
      onPointerDown: (e) => {
        finger.current = e.pointerType === 'touch';
        // While arranging, a hold picks the card up.
        if (e.target.closest(OWN_HOLD) || e.currentTarget.closest('.widget-arranging')) return;
        hold.onPointerDown(e);
      },
      // A right click with a mouse stays the browser's.
      onContextMenu: (e) => {
        if (finger.current && !e.target.closest(OWN_HOLD)) hold.onContextMenu(e);
      },
    } : null;

    return (
      <div
        ref={ref}
        className="relative h-full group"
        data-size-tier={tier}
        data-size-cols={cols}
        data-size-rows={rows}
      >
        <div
          className={`um-card flex flex-col overflow-hidden h-full ${className}`}
          data-ink={retro?.["--w-mono"] === RETRO_WHITE ? "white" : undefined}
          {...holds}
          style={{
            backgroundColor: "var(--card-bg)",
            backgroundImage: "var(--card-texture, none)",
            backgroundSize: "var(--card-texture-size, auto)",
            backgroundPosition: "var(--card-texture-position, 0 0)",
            backgroundAttachment: "var(--card-texture-attachment, scroll)",
            backgroundRepeat: "var(--card-texture-repeat, repeat)",
            border: "var(--card-border-width, 1px) solid var(--card-border)",
            borderRadius: "var(--card-radius, 1rem)",
            boxShadow: "var(--card-shadow)",
            color: "var(--w-ink-1)",
            // Size container: widget content can scale with cqw / cqh / cqmin
            // units instead of viewport-based clamp()s, so it follows the card.
            containerType: "size",
            containerName: "widget",
            ...cardStyle,
            ...retro,
          }}
        >
          {typeof children === "function" ? children({ openSettings }) : children}
        </div>

        {paper && <PenOutline seed={actions?.id ?? settingsTitle} />}

        {/* Three-dots button: absolute top-right corner of the widget */}
        {hasMenu && (
          <div
            className="um-widget-options absolute z-20"
          >
            <Button variant="bare"
              ref={btnRef}
              onClick={() => {
                setMenuAnchor((prev) =>
                  prev ? null : btnRef.current?.getBoundingClientRect() ?? null,
                );
              }}
              className="um-widget-options__btn w-7 h-7 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-200"
              style={{
                backgroundColor: "var(--float-bg)",
                color: "var(--w-ink-3)",
                border:
                  "var(--card-border-width, 1px) solid var(--card-border)",
                borderRadius: "50%",
                pointerEvents: "auto",
              }}
              onPointerEnter={preload || undefined}
              onFocus={preload || undefined}
              aria-label="Widget options"
              aria-haspopup="menu"
              aria-expanded={!!menuAnchor}
            >
              <svg
                width="14"
                height="4"
                viewBox="0 0 14 4"
                fill="currentColor"
                aria-hidden="true"
              >
                <circle cx="2" cy="2" r="1.5" />
                <circle cx="7" cy="2" r="1.5" />
                <circle cx="12" cy="2" r="1.5" />
              </svg>
            </Button>
          </div>
        )}

        {/* Context menu: shared ActionMenu (portal, outside-click + Escape). */}
        {menuAnchor && (
          <ActionMenu
            anchor={menuAnchor}
            items={menuItems}
            onClose={() => setMenuAnchor(null)}
            triggerRef={btnRef}
          />
        )}

        {/* Settings modal (its Suspense boundary for lazy panels is inside) */}
        {modalOpen && (
          <BaseSettingsModal
            title={settingsTitle}
            onClose={closeModal}
            type={actions.type}
          >
            {typeof settingsContent === "function"
              ? settingsContent(closeModal)
              : settingsContent}
          </BaseSettingsModal>
        )}
      </div>
    );
  },
);

BaseWidget.displayName = "BaseWidget";
