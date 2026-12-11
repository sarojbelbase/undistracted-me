import { Button } from "../../components/ui/Button";

/**
 * EmptyFace: the size-aware empty state shared by the weather, stock, rss and
 * media widgets. One short line plus one clear action, never an illustration.
 *
 *   1x1  a single glyph and a verb; the whole tile is the action
 *   2x1  glyph, the line and a small action button in one row
 *   2x2+ glyph, the line and an action button, centred
 *
 * Props:
 *   cols, rows  – the widget's size in cells (from useWidgetSize)
 *   icon        – glyph node (sized here)
 *   line        – the short sentence, e.g. "Set a location"
 *   verb        – the 1x1 label and the button label, e.g. "Add"
 *   onAction    – () => void; omit for a faceless (read-only) state
 *   actionLabel – button label for 2x1 and up (defaults to `verb`)
 */
export const EmptyFace = ({ cols, rows, icon, line, verb, onAction, actionLabel }) => {
  const stop = (e) => e.stopPropagation();
  const label = actionLabel ?? verb;
  const glyph = (size) => (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        flexShrink: 0,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--w-surface-2)",
        border: "1px solid var(--w-divider)",
        color: "var(--w-ink-3)",
      }}
    >
      {icon}
    </span>
  );

  // 1x1: glyph + verb. The tile itself is the button.
  if (cols === 1 && rows === 1) {
    const Tag = onAction ? "button" : "div";
    return (
      <Tag
        type={onAction ? "button" : undefined}
        onClick={onAction}
        onMouseDown={onAction ? stop : undefined}
        aria-label={onAction ? line : undefined}
        style={{
          flex: 1,
          minHeight: 0,
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "6cqmin",
          background: "none",
          border: 0,
          padding: 0,
          color: "var(--w-ink-1)",
          cursor: onAction ? "pointer" : "default",
        }}
      >
        {glyph("38cqmin")}
        <span
          style={{
            maxWidth: "100%",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            textAlign: "center",
            fontSize: "0.78rem",
            fontWeight: 600,
            color: onAction ? "var(--w-accent)" : "var(--w-ink-4)",
            lineHeight: 1.15,
          }}
        >
          {verb}
        </span>
      </Tag>
    );
  }

  // 2x1 strip: one row.
  if (rows === 1) {
    return (
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <span
          style={{
            flex: 1,
            minWidth: 0,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            fontSize: "0.9rem",
            fontWeight: 600,
            lineHeight: 1.25,
            color: "var(--w-ink-2)",
          }}
        >
          {line}
        </span>
        {onAction && (
          <Button variant="soft" size="sm" onClick={onAction} onMouseDown={stop}>
            {label}
          </Button>
        )}
      </div>
    );
  }

  // 2x2 and up: stacked and centred.
  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        textAlign: "center",
      }}
    >
      {glyph(48)}
      <span
        style={{
          maxWidth: "100%",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
          fontSize: "1rem",
          fontWeight: 600,
          lineHeight: 1.25,
          color: "var(--w-ink-1)",
        }}
      >
        {line}
      </span>
      {onAction && (
        <Button variant="soft" size="sm" onClick={onAction} onMouseDown={stop}>
          {label}
        </Button>
      )}
    </div>
  );
};

EmptyFace.displayName = "EmptyFace";
