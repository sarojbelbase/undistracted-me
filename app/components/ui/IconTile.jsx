/**
 * IconTile (atom): the one leading plate for a row or a list item.
 *
 * Replaces the four different leading visuals that grew up independently: the
 * raw favicon, the pastel avatar disc, a color dot plus icon and the square
 * checkbox. A single footprint means every list on the canvas starts a row the
 * same way.
 *
 * It is purely presentational and aria-hidden: the row's accessible name
 * carries the meaning, so the tile never has to.
 *
 * Props:
 *   size      – "sm" 20px | "md" 24px (default) | "lg" 32px
 *   tone      – "neutral" | "favicon" | "accent" | "solid" (default "neutral")
 *   color     – CSS color, only used by the "solid" tone (sets --tile-color)
 *   className – extra classes, appended after the tile modifiers
 *   style     – extra inline style, merged after --tile-color
 *
 * Styling lives in app/styles/_ui.scss (.um-tile*). That file loads before
 * _v5-polish.scss, where ProfileTile also owns a .um-tile base rule, so the
 * tile rules are compound selectors and only apply when a size modifier is
 * present (ProfileTile never passes one).
 *
 * Usage:
 *   <IconTile size="md" tone="favicon">
 *     <FaviconIcon url={watch.url} size={16} inTile />
 *   </IconTile>
 *   <IconTile tone="solid" color={colorFor(sub)}>{initial}</IconTile>
 *
 * @since 5.1.0
 */
export const IconTile = ({
  size = "md",
  tone = "neutral",
  color,
  className = "",
  style,
  children,
  ...rest
}) => (
  <span
    aria-hidden="true"
    className={`um-tile um-tile--${size} um-tile--${tone} ${className}`.trim()}
    style={color ? { "--tile-color": color, ...style } : style}
    {...rest}
  >
    {children}
  </span>
);

export default IconTile;
