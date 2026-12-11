/**
 * EmptyState: a minimal empty state: an optional icon, one title, one sentence,
 * and at most one optional action button. No numbered steps, no emoji.
 *
 * Props:
 *   icon     – ReactNode (optional); leading icon, rendered muted above the title
 *   title    – string; short heading
 *   text     – string; one sentence of what to do
 *   action   – ReactNode (optional); a single button
 *   size     – "default" | "sm"; "sm" is a quieter, muted variant for cramped
 *              widget faces (smaller type, softer ink, more air per word)
 *   fill     – boolean; when true the empty state grows to fill and center in a
 *              flex-column widget body (no-op inside a row wrapper)
 *   row      – boolean; for a short, wide card (a 2x1 strip): the icon sits
 *              beside the words instead of above them
 */
export const EmptyState = ({ icon, title, text, action, size = "default", fill = false, row = false }) => {
  const sm = size === "sm";
  const cls = ["um-empty", sm && "um-empty--sm", fill && "um-empty--fill", row && "um-empty--row"]
    .filter(Boolean)
    .join(" ");
  const words = (
    <>
      <div
        className={sm ? "um-empty__title" : "w-heading"}
        style={sm ? undefined : { color: "var(--w-ink-1)" }}
      >
        {title}
      </div>
      {text ? (
        <p
          className={sm ? "um-empty__text" : "w-body"}
          style={sm ? undefined : { color: "var(--w-ink-4)", maxWidth: 260, margin: 0 }}
        >
          {text}
        </p>
      ) : null}
      {action}
    </>
  );
  return (
    <div className={cls}>
      {icon ? (
        <div className="um-empty__icon" aria-hidden="true">
          {icon}
        </div>
      ) : null}
      {row ? <div className="um-empty__body">{words}</div> : words}
    </div>
  );
};
