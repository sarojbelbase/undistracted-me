/**
 * PillButton: a toggle button with active/inactive states.
 *
 * Props:
 *  active    – Whether this option is currently selected
 *  variant   – "pill" (default, rounded-full) | "chip" (rounded-md, tinted active style)
 *  tinted    – When true, active state uses accent-tinted bg instead of solid accent
 *  accent    – When true, accent-tinted in BOTH states (focus-timer style):
 *              inactive = subtle accent wash, active = solid accent
 *  fm        – When true, the inactive state uses Focus Mode `--fm-*` tokens
 *              (glass card surface, ink, border) instead of the Canvas tokens,
 *              so the chip reads correctly on the dark Focus Mode backdrop.
 *  onClick   – Click handler
 *  children  – Button label text
 */
import { useSettingsStore } from "../../store";

export const PillButton = ({
  active,
  variant = "pill",
  tinted = false,
  accent = false,
  fm = false,
  onClick,
  className = "",
  children,
  ...rest
}) => {
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const isComic = cardStyle === "comic";
  const isChip = variant === "chip";
  const useTinted = isChip || tinted;

  let activeStyle;
  if (accent) {
    // Focus-timer presets: borderless pills tinted with the accent color.
    // Inactive uses the same 12% accent wash as the daily widget's mode badge.
    activeStyle = active
      ? {
        backgroundColor: "var(--w-accent)",
        color: "var(--w-accent-fg)",
      }
      : {
        background: "color-mix(in srgb, var(--w-accent) 12%, transparent)",
        color: "var(--w-accent)",
      };
  } else if (active && useTinted) {
    activeStyle = isComic
      ? {
        background: "color-mix(in srgb, var(--w-accent) 18%, transparent)",
        color: "var(--w-accent)",
        border:
          "1.5px solid color-mix(in srgb, var(--w-accent) 40%, transparent)",
      }
      : {
        background: "color-mix(in srgb, var(--w-accent) 14%, transparent)",
        color: "var(--w-accent)",
        border:
          "1px solid color-mix(in srgb, var(--w-accent) 30%, transparent)",
      };
  } else if (active) {
    activeStyle = isComic
      ? {
        backgroundColor: "var(--w-accent)",
        color: "var(--w-accent-fg)",
        border: "1.5px solid transparent",
      }
      : {
        backgroundColor: "var(--w-accent)",
        color: "var(--w-accent-fg)",
        border: "1px solid transparent",
      };
  } else if (fm) {
    // Focus Mode inactive chip: the `--fm-*` vars are set on `.fm-root`, so
    // this glass pill matches the top bar surface (see TopZone Canvas pill).
    activeStyle = {
      backgroundColor: "var(--fm-card-bg)",
      backgroundImage: "var(--glass-pic, none)",
      backgroundPosition: "center",
      backgroundSize: "cover",
      backgroundAttachment: "fixed",
      backgroundRepeat: "no-repeat",
      color: "var(--fm-ink-1)",
      border: "1px solid var(--fm-card-border)",
    };
  } else {
    activeStyle = isComic
      ? {
        backgroundColor: "rgba(0,0,0,0.04)",
        color: "var(--w-ink-4)",
        border: "1.5px solid rgba(0,0,0,0.18)",
      }
      : {
        backgroundColor: "rgba(0,0,0,0.04)",
        color: "var(--w-ink-4)",
        border: "1px solid var(--w-divider)",
      };
  }

  const shape = isChip ? "rounded-md" : "rounded-full";

  return (
    <button
      type="button"
      {...rest}
      onClick={onClick}
      onMouseDown={(e) => e.stopPropagation()}
      className={`px-2.5 py-0.5 ${shape} text-xs font-medium transition-colors cursor-pointer ${className}`}
      style={activeStyle}
    >
      {children}
    </button>
  );
};
