import {
  useState,
  useRef,
  useContext,
  useCallback,
  forwardRef,
  Suspense,
} from "react";
import { GearFill, Trash3Fill } from '../icons';
import { FilesFillIcon } from "../assets/svg/FilesFillIcon";
import { BaseSettingsModal } from "./BaseSettingsModal";
import { ConfirmButton } from "../components/ui/ConfirmButton";
import { ActionMenu } from "../components/ui/ActionMenu";
import { WidgetActionsContext } from "./WidgetActionsContext";
import { useWidgetSize } from "./WidgetSizeContext";
import { useProfilesStore } from "../profiles/useProfilesStore";
import { useWidgetInstancesStore } from "../store/useWidgetInstancesStore";
import {
  isInstanceVisibleIn,
  setInstanceShown,
} from "../profiles/widgetVisibility";
import { Button } from '../components/ui/Button';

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
 *    settings panel (see `lazyPanel`) is fetched before the click. The modal
 *    sits in a Suspense boundary with no fallback, so it appears whole.
 *  - ref: forwarded to the outer wrapper div (for ResizeObserver / sizing).
 *
 * The ⋯ context menu is the shared `ActionMenu` primitive. Grid widgets also
 * expose a "Show in profiles" checklist (P2-05) listing every profile and
 * whether this instance is visible in it; toggling a profile writes that
 * profile's `widgets.visible` via `app/profiles/widgetVisibility.js`.
 */
export const BaseWidget = forwardRef(
  (
    {
      children,
      className = "",
      onRemove = null,
      settingsContent = null,
      settingsTitle = "Settings",
      settingsNoHeader = false,
      modalWidth = "w-80",
      cardStyle = {},
      preload = null,
    },
    ref,
  ) => {
    // Size in cells + tier, exposed as data attributes so widget stylesheets can
    // adapt without each widget measuring itself.
    const { cols, rows, tier } = useWidgetSize();
    const [menuAnchor, setMenuAnchor] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);

    // Per-widget-instance actions (duplicate) provided by WidgetGrid.
    // Absent (null defaults) when BaseWidget renders outside a grid context.
    const actions = useContext(WidgetActionsContext);
    const hasDuplicate = !!(actions && actions.duplicate);
    // Instance id for the "Show in profiles" checklist: only grid widgets
    // (which sit inside a WidgetActionsContext) carry one.
    const instanceId = actions && actions.id;

    // Per-profile visibility state (P2-05). The profiles list drives the
    // checklist; the shared instance ids let us materialize 'all' when hiding.
    const profiles = useProfilesStore((s) => s.profiles);
    const updateProfile = useProfilesStore((s) => s.updateProfile);
    const instances = useWidgetInstancesStore((s) => s.instances || []);

    // Stable close callback so the Modal's Escape-key listener doesn't re-register
    // on every widget render (clock widgets re-render once a second).
    const closeModal = useCallback(() => {
      setModalOpen(false);
    }, []);

    const btnRef = useRef(null);

    // Build the ⋯ menu items. "Show in profiles" appears only for grid widgets
    // once two or more profiles exist (a one-profile list would be a no-op).
    const menuItems = [];
    if (settingsContent) {
      menuItems.push({
        label: "Settings",
        icon: <GearFill size={14} aria-hidden="true" />,
        onSelect: () => setModalOpen(true),
      });
    }
    if (instanceId && profiles.length >= 2) {
      const allInstanceIds = instances.map((i) => i.id);
      menuItems.push({
        label: "Show in profiles",
        checklist: profiles.map((profile) => ({
          label: profile.name,
          checked: isInstanceVisibleIn(instanceId, profile.widgets),
          onSelect: () => {
            // Toggle this instance in `profile`, materializing 'all' into an
            // explicit list when hiding (see app/profiles/widgetVisibility.js).
            const next = setInstanceShown(
              profile.widgets,
              instanceId,
              allInstanceIds,
              !isInstanceVisibleIn(instanceId, profile.widgets),
            );
            updateProfile(profile.id, { widgets: next });
          },
        })),
      });
    }
    if (hasDuplicate) {
      menuItems.push({
        label: "Duplicate",
        icon: <FilesFillIcon size={14} />,
        onSelect: () => actions.duplicate(),
      });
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

    return (
      <div
        ref={ref}
        className="relative h-full group"
        data-size-tier={tier}
        data-size-cols={cols}
        data-size-rows={rows}
      >
        <div
          className={`flex flex-col overflow-hidden h-full ${className}`}
          style={{
            backgroundColor: "var(--card-bg)",
            backgroundImage: "var(--card-texture, none)",
            backgroundSize: "var(--card-texture-size, auto)",
            backgroundPosition: "var(--card-texture-position, 0 0)",
            backdropFilter: "var(--card-blur)",
            WebkitBackdropFilter: "var(--card-blur)",
            border: "var(--card-border-width, 1px) solid var(--card-border)",
            borderRadius: "var(--card-radius, 1rem)",
            boxShadow: "var(--card-shadow)",
            color: "var(--w-ink-1)",
            // Size container: widget content can scale with cqw / cqh / cqmin
            // units instead of viewport-based clamp()s, so it follows the card.
            containerType: "size",
            containerName: "widget",
            ...cardStyle,
          }}
        >
          {children}
        </div>

        {/* Three-dots button: absolute top-right corner of the widget */}
        {hasMenu && (
          <div
            className="absolute z-20"
            style={{ top: -14, right: -14, pointerEvents: "none" }}
          >
            <Button variant="bare"
              ref={btnRef}
              onClick={() => {
                setMenuAnchor((prev) =>
                  prev ? null : btnRef.current?.getBoundingClientRect() ?? null,
                );
              }}
              className="w-7 h-7 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-200"
              style={{
                backgroundColor: "var(--card-bg)",
                backdropFilter: "var(--card-blur)",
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

        {/* Settings modal. The boundary wraps the whole shell so a lazy
            settings panel shows the modal complete, never header-first. */}
        {modalOpen && (
          <Suspense fallback={null}>
            <BaseSettingsModal
              title={settingsTitle}
              onClose={closeModal}
              width={modalWidth}
              noHeader={settingsNoHeader}
            >
              {typeof settingsContent === "function"
                ? settingsContent(closeModal)
                : settingsContent}
            </BaseSettingsModal>
          </Suspense>
        )}
      </div>
    );
  },
);

BaseWidget.displayName = "BaseWidget";
