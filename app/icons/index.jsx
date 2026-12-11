/**
 * Icon registry: dooicons (cartoon-style) glyphs.
 *
 * 178 components, one per icon name used in the app, each a forwardRef SVG
 * (viewBox 0 0 24 24) exposing the same API as the previous icon library:
 * color, size, title, className. The `bi bi-<name>` classes are preserved.
 *
 * @since 5.2.0
 */
import { forwardRef } from 'react';
export const AirplaneFill = /*#__PURE__*/ forwardRef(function AirplaneFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-airplane-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M12 1c-.353 0-.706.135-.956.256a4.3 4.3 0 0 0-.869.56C9.655 2.245 9 3 9 4v4.5l-6.4 4.8A4 4 0 0 0 1 16.5v.5a1 1 0 0 0 1.258.966l6.412-1.71.261 1.833-2.211 1.843A2 2 0 0 0 6 21.468V22a1 1 0 0 0 1.196.98c1.395-.278 4.306-.477 4.804-.51.498.033 3.409.232 4.804.51A1 1 0 0 0 18 22v-.532a2 2 0 0 0-.72-1.536l-2.211-1.843.261-1.832 6.412 1.71A1 1 0 0 0 23 17v-.5a4 4 0 0 0-1.6-3.2L15 8.5V4c0-1-.655-1.754-1.175-2.185a4.3 4.3 0 0 0-.869-.56C12.706 1.136 12.353 1 12 1Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const AlarmFill = /*#__PURE__*/ forwardRef(function AlarmFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-alarm-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M5.707 2.293a1 1 0 0 1 0 1.414l-3 3a1 1 0 0 1-1.414-1.414l3-3a1 1 0 0 1 1.414 0Z"/><path d="M18.293 2.293a1 1 0 0 1 1.414 0l3 3a1 1 0 0 1-1.414 1.414l-3-3a1 1 0 0 1 0-1.414Z"/><path fill-rule="evenodd" d="M3 13a9 9 0 1 1 18 0 9 9 0 0 1-18 0Zm10-3.102a1 1 0 1 0-2 0v3.819a1.5 1.5 0 0 0 .728 1.286l2.315 1.393a1 1 0 1 0 1.031-1.714L13 13.434z" clip-rule="evenodd"/>
    </svg>
  );
});

export const ArrowClockwise = /*#__PURE__*/ forwardRef(function ArrowClockwise({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-arrow-clockwise', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M16.872 2.26a1 1 0 0 1 1.831.017 16 16 0 0 1 1.119 3.975 1.42 1.42 0 0 1-.408 1.235c-.25.247-.548.37-.703.429l-.123.046a16 16 0 0 1-3.685.897 1 1 0 0 1-.931-1.577l.346-.48q.388-.54.744-1.099a7 7 0 1 0 3.718 8.048 1 1 0 0 1 1.936.498C19.717 18.131 16.195 21 12 21a9 9 0 1 1 4.063-17.033q.3-.576.566-1.168z"/>
    </svg>
  );
});

export const ArrowCounterclockwise = /*#__PURE__*/ forwardRef(function ArrowCounterclockwise({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-arrow-counterclockwise', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M7.126 2.26a1 1 0 0 0-1.831.017 16 16 0 0 0-1.119 3.975 1.42 1.42 0 0 0 .408 1.235c.25.247.548.37.703.429l.123.046a16 16 0 0 0 3.685.897 1 1 0 0 0 .931-1.577l-.346-.48q-.388-.54-.744-1.099a7 7 0 1 1-3.718 8.048 1 1 0 1 0-1.936.498A9 9 0 0 0 11.998 21 9 9 0 1 0 7.935 3.967q-.3-.576-.566-1.168z"/>
    </svg>
  );
});

export const ArrowDown = /*#__PURE__*/ forwardRef(function ArrowDown({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-arrow-down', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="m17.95 13.17-4.95.25V4a1 1 0 1 0-2 0v9.419l-4.95-.248a1 1 0 0 0-.854 1.593 31.2 31.2 0 0 0 5.585 5.807 1.95 1.95 0 0 0 2.438 0 31.2 31.2 0 0 0 5.585-5.807 1 1 0 0 0-.854-1.593Z"/>
    </svg>
  );
});

export const ArrowLeft = /*#__PURE__*/ forwardRef(function ArrowLeft({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-arrow-left', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M10.83 6.05 10.58 11H20a1 1 0 1 1 0 2h-9.419l.248 4.95a1 1 0 0 1-1.593.854 31.2 31.2 0 0 1-5.807-5.584 1.95 1.95 0 0 1 0-2.44 31.2 31.2 0 0 1 5.807-5.584 1 1 0 0 1 1.593.854Z"/>
    </svg>
  );
});

export const ArrowRepeat = /*#__PURE__*/ forwardRef(function ArrowRepeat({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-arrow-repeat', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M17.51 1.47a1 1 0 0 1 .91.607 16 16 0 0 1 1.118 3.975 1.48 1.48 0 0 1-.917 1.588 16 16 0 0 1-4.001 1.02 1 1 0 0 1-.932-1.577l.358-.498q.362-.504.697-1.026a7.001 7.001 0 0 0-9.605 7.825 1 1 0 1 1-1.96.397 9.001 9.001 0 0 1 12.574-9.962q.309-.593.585-1.202l.251-.558a1 1 0 0 1 .922-.589Z"/><path d="M19.757 9.804a1 1 0 0 1 1.14.837 9.001 9.001 0 0 1-12.65 9.54q-.308.59-.584 1.198l-.252.558a1 1 0 0 1-1.83-.018 16 16 0 0 1-1.12-3.975 1.48 1.48 0 0 1 .918-1.588 16 16 0 0 1 4.001-1.019 1 1 0 0 1 .932 1.577l-.358.497q-.363.505-.698 1.03a7.001 7.001 0 0 0 9.664-7.497 1 1 0 0 1 .837-1.14Z"/>
    </svg>
  );
});

export const ArrowRight = /*#__PURE__*/ forwardRef(function ArrowRight({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-arrow-right', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="m14.17 6.05.25 4.95H3a1 1 0 1 0 0 2h11.419l-.248 4.95a1 1 0 0 0 1.593.854 31.2 31.2 0 0 0 5.807-5.584 1.95 1.95 0 0 0 0-2.44 31.2 31.2 0 0 0-5.807-5.584 1 1 0 0 0-1.593.854Z"/>
    </svg>
  );
});

export const ArrowUp = /*#__PURE__*/ forwardRef(function ArrowUp({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-arrow-up', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M17.95 10.83 13 10.58V20a1 1 0 1 1-2 0v-9.419l-4.95.248a1 1 0 0 1-.854-1.593 31.2 31.2 0 0 1 5.585-5.807 1.95 1.95 0 0 1 2.438 0 31.2 31.2 0 0 1 5.585 5.807 1 1 0 0 1-.854 1.593Z"/>
    </svg>
  );
});

export const ArrowUpRight = /*#__PURE__*/ forwardRef(function ArrowUpRight({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-arrow-up-right', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="m17.515 14.9-3.325-3.676-8.074 8.074a1 1 0 0 1-1.414-1.414l8.074-8.074-3.675-3.325a1 1 0 0 1 .522-1.73 31.2 31.2 0 0 1 8.055-.158 1.95 1.95 0 0 1 1.725 1.725 31.2 31.2 0 0 1-.157 8.054 1 1 0 0 1-1.73.523Z"/>
    </svg>
  );
});

export const ArrowUpRightCircleFill = /*#__PURE__*/ forwardRef(function ArrowUpRightCircleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-arrow-up-right-circle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M19.561 3.103a19.8 19.8 0 0 0-5.174.15 1 1 0 0 0-.49 1.749l1.347 1.146q.322.275.634.56l-6.585 6.585a1 1 0 1 0 1.414 1.414l6.585-6.585q.285.313.56.634l1.146 1.347a1 1 0 0 0 1.749-.49c.276-1.718.326-3.458.15-5.174a1.496 1.496 0 0 0-1.336-1.336Z"/><path d="M10.585 5.022a1 1 0 0 0-.17-1.993A8.11 8.11 0 0 0 3 11.111V12a9 9 0 0 0 9 9h.889a8.11 8.11 0 0 0 8.082-7.415 1 1 0 1 0-1.993-.17A6.11 6.11 0 0 1 12.888 19H12a7 7 0 0 1-7-7v-.889a6.11 6.11 0 0 1 5.585-6.089Z"/>
    </svg>
  );
});

export const ArrowsFullscreen = /*#__PURE__*/ forwardRef(function ArrowsFullscreen({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-arrows-fullscreen', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M4.488 3.082a19.5 19.5 0 0 1 5.01.188 1 1 0 0 1 .481 1.75L8.75 6.06a23 23 0 0 0-2.69 2.69L5.02 9.98a1 1 0 0 1-1.75-.482 19.5 19.5 0 0 1-.188-5.01 1.555 1.555 0 0 1 1.406-1.406Z"/><path d="M19.515 3.082a19.5 19.5 0 0 0-5.01.188 1 1 0 0 0-.481 1.75l1.229 1.04a23 23 0 0 1 2.69 2.69l1.04 1.23a1 1 0 0 0 1.75-.482 19.5 19.5 0 0 0 .189-5.01 1.555 1.555 0 0 0-1.407-1.406Z"/><path d="M19.512 20.918c-1.662.154-3.346.09-5.01-.188a1 1 0 0 1-.482-1.75l1.23-1.04a23 23 0 0 0 2.69-2.69l1.04-1.23a1 1 0 0 1 1.75.482 19.5 19.5 0 0 1 .188 5.01 1.555 1.555 0 0 1-1.406 1.406Z"/><path d="M4.485 20.918c1.661.154 3.345.09 5.01-.188a1 1 0 0 0 .481-1.75l-1.23-1.04a23 23 0 0 1-2.689-2.69l-1.04-1.23a1 1 0 0 0-1.75.482 19.5 19.5 0 0 0-.189 5.01 1.555 1.555 0 0 0 1.407 1.406Z"/>
    </svg>
  );
});

export const BagFill = /*#__PURE__*/ forwardRef(function BagFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-bag-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M21.589 14.645c-.423-3.23-2.39-6.704-5.407-8.203l1.41-3.526a1 1 0 0 0-.556-1.3l-.65-.26a4.97 4.97 0 0 0-4.607.48 2.98 2.98 0 0 1-2.233.441l-.977-.195a1 1 0 0 0-1.11 1.387l1.168 2.627c-3.313 1.178-5.537 4.708-6.134 8.028-.341 1.895-.191 3.881.694 5.504.909 1.667 2.536 2.839 4.881 3.13a32 32 0 0 0 7.864 0c2.235-.278 3.823-1.355 4.756-2.91.911-1.52 1.138-3.39.9-5.203ZM12.889 3.5a2.97 2.97 0 0 1 2.47-.385l-1.075 2.689a7 7 0 0 0-1.247-.114h-2.073q-.164 0-.326.008l-.606-1.364a4.97 4.97 0 0 0 2.856-.834Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const BarChartFill = /*#__PURE__*/ forwardRef(function BarChartFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-bar-chart-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M2 13.667c0-.62 0-.93.068-1.185a2 2 0 0 1 1.414-1.414C3.737 11 4.047 11 4.667 11s.93 0 1.184.068a2 2 0 0 1 1.414 1.414c.068.255.068.565.068 1.185V20.4c0 .56 0 .84-.109 1.054a1 1 0 0 1-.437.437C6.573 22 6.293 22 5.733 22H5.2c-1.12 0-1.68 0-2.108-.218a2 2 0 0 1-.874-.874C2 20.48 2 19.92 2 18.8z"/><path d="M9.333 4.667c0-.62 0-.93.068-1.185a2 2 0 0 1 1.415-1.414C11.07 2 11.38 2 12 2s.93 0 1.184.068A2 2 0 0 1 14.6 3.482c.068.255.068.565.068 1.185V20.4c0 .56 0 .84-.11 1.054a1 1 0 0 1-.436.437c-.214.109-.494.109-1.054.109h-2.134c-.56 0-.84 0-1.054-.109a1 1 0 0 1-.437-.437c-.109-.214-.109-.494-.109-1.054z"/><path d="M16.667 9.667c0-.62 0-.93.068-1.185a2 2 0 0 1 1.414-1.414C18.403 7 18.713 7 19.333 7s.93 0 1.185.068a2 2 0 0 1 1.414 1.414c.068.255.068.565.068 1.185V18.8c0 1.12 0 1.68-.218 2.108a2 2 0 0 1-.874.874C20.48 22 19.92 22 18.8 22h-.533c-.56 0-.84 0-1.054-.109a1 1 0 0 1-.437-.437c-.11-.214-.11-.494-.11-1.054z"/>
    </svg>
  );
});

export const BatteryHalf = /*#__PURE__*/ forwardRef(function BatteryHalf({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-battery-half', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M7.964 5h6.072c.901 0 1.629 0 2.22.04.61.042 1.148.13 1.657.34a5 5 0 0 1 2.706 2.707c.126.302.207.615.262.946q.137.018.266.052a2.5 2.5 0 0 1 1.768 1.768c.086.323.086.685.085 1.054v.186c0 .369.001.731-.085 1.054a2.5 2.5 0 0 1-1.768 1.768q-.13.034-.266.052a4.2 4.2 0 0 1-.262.946 5 5 0 0 1-2.706 2.706c-.51.212-1.048.3-1.656.34-.592.041-1.32.041-2.221.041H7.964c-.901 0-1.629 0-2.22-.04-.61-.042-1.148-.13-1.657-.34a5 5 0 0 1-2.706-2.707c-.212-.51-.3-1.048-.34-1.656C1 13.665 1 12.937 1 12.036v-.072c0-.901 0-1.629.04-2.22.042-.61.13-1.148.34-1.657A5 5 0 0 1 4.088 5.38c.51-.212 1.048-.3 1.656-.34C6.335 5 7.063 5 7.964 5ZM7 10a1 1 0 0 0-2 0v4a1 1 0 1 0 2 0zm5 0a1 1 0 1 0-2 0v4a1 1 0 1 0 2 0z" clip-rule="evenodd"/>
    </svg>
  );
});

export const BellFill = /*#__PURE__*/ forwardRef(function BellFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-bell-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M3.822 9.526a8.207 8.207 0 0 1 16.358 0l.355 4.262c.03.374.15.735.32 1.246a2.587 2.587 0 0 1-2.17 3.387q-1.436.16-2.876.25a3.843 3.843 0 0 1-7.616 0q-1.44-.09-2.877-.25a2.588 2.588 0 0 1-2.17-3.39c.171-.51.29-.872.32-1.245zm6.44 9.24a1.843 1.843 0 0 0 3.478 0l-.294.008a61 61 0 0 1-3.184-.008Z"/>
    </svg>
  );
});

export const Bookmark = /*#__PURE__*/ forwardRef(function Bookmark({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-bookmark', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M11.8 1c-1.668 0-2.748 0-3.654.294a6 6 0 0 0-3.852 3.852C3.999 6.052 4 7.13 4 8.8V22a1 1 0 0 0 1.65.76l1.795-1.538c.935-.802 1.595-1.367 2.148-1.773.544-.398.927-.599 1.288-.704a4 4 0 0 1 2.238 0c.361.105.744.306 1.288.704.553.406 1.213.971 2.149 1.773l1.793 1.537A1 1 0 0 0 20 22V8.8c0-1.669 0-2.748-.294-3.654a6 6 0 0 0-3.852-3.852C14.948.999 13.87.999 12.2 1z"/>
    </svg>
  );
});

export const BookmarkCheckFill = /*#__PURE__*/ forwardRef(function BookmarkCheckFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-bookmark-check-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M11.8 1h.4c1.669 0 2.748 0 3.654.294a6 6 0 0 1 3.852 3.852c.295.906.294 1.986.294 3.655V22a1 1 0 0 1-1.65.758l-1.794-1.537c-.936-.802-1.596-1.367-2.15-1.773-.543-.398-.926-.599-1.287-.704a4 4 0 0 0-2.238 0c-.361.105-.744.306-1.288.704-.553.406-1.213.971-2.148 1.773L5.65 22.759A1 1 0 0 1 4 22V8.8c0-1.669 0-2.748.294-3.654a6 6 0 0 1 3.852-3.852C9.052.999 10.132 1 11.8 1Zm3.764 7.826a1 1 0 0 0-1.128-1.652 14 14 0 0 0-3.575 3.53L9.707 9.551a1 1 0 0 0-1.414 1.415L10.33 13a1 1 0 0 0 1.574-.21 12 12 0 0 1 3.66-3.964Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const BookmarkFill = /*#__PURE__*/ forwardRef(function BookmarkFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-bookmark-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M11.8 1c-1.668 0-2.748 0-3.654.294a6 6 0 0 0-3.852 3.852C3.999 6.052 4 7.13 4 8.8V22a1 1 0 0 0 1.65.76l1.795-1.538c.935-.802 1.595-1.367 2.148-1.773.544-.398.927-.599 1.288-.704a4 4 0 0 1 2.238 0c.361.105.744.306 1.288.704.553.406 1.213.971 2.149 1.773l1.793 1.537A1 1 0 0 0 20 22V8.8c0-1.669 0-2.748-.294-3.654a6 6 0 0 0-3.852-3.852C14.948.999 13.87.999 12.2 1z"/>
    </svg>
  );
});

export const BookmarkPlus = /*#__PURE__*/ forwardRef(function BookmarkPlus({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-bookmark-plus', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M11.8 1h.4c1.669 0 2.748 0 3.654.294a6 6 0 0 1 3.852 3.852c.295.906.294 1.986.294 3.655V22a1 1 0 0 1-1.65.758l-1.794-1.537c-.936-.802-1.596-1.367-2.15-1.773-.543-.398-.926-.599-1.287-.704a4 4 0 0 0-2.238 0c-.361.105-.744.306-1.288.704-.553.406-1.213.971-2.148 1.773L5.65 22.759A1 1 0 0 1 4 22V8.8c0-1.669 0-2.748.294-3.654a6 6 0 0 1 3.852-3.852C9.052.999 10.132 1 11.8 1ZM13 7a1 1 0 1 0-2 0v2H9a1 1 0 0 0 0 2h2v2a1 1 0 1 0 2 0v-2h2a1 1 0 1 0 0-2h-2z" clip-rule="evenodd"/>
    </svg>
  );
});

export const BoxArrowUpRight = /*#__PURE__*/ forwardRef(function BoxArrowUpRight({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-box-arrow-up-right', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M19.561 3.103a19.8 19.8 0 0 0-5.174.15 1 1 0 0 0-.49 1.749l1.347 1.146q.322.275.634.56l-6.585 6.585a1 1 0 1 0 1.414 1.414l6.585-6.585q.285.313.56.634l1.146 1.347a1 1 0 0 0 1.749-.49c.276-1.718.326-3.458.15-5.174a1.496 1.496 0 0 0-1.336-1.336Z"/><path d="M10.504 5.001a1 1 0 1 0-.009-2c-1.642.008-2.8.045-3.791.456a6 6 0 0 0-3.247 3.247c-.25.602-.356 1.244-.407 1.992C3 9.428 3 10.33 3 11.464V12l-.001.51c-.003.952-.005 1.907.072 2.856.073.895.227 1.659.583 2.358a6 6 0 0 0 2.622 2.622c.7.356 1.463.51 2.358.583.875.071 1.959.071 3.322.071h1.694c1.25 0 2.058 0 2.75-.166a6 6 0 0 0 4.434-4.433C21 15.709 21 14.9 21 13.65v-.15a1 1 0 1 0-2 0c0 1.452-.007 2.003-.11 2.434a4 4 0 0 1-2.956 2.956c-.432.103-.982.11-2.434.11H12c-1.417 0-2.42 0-3.203-.065-.772-.063-1.243-.182-1.613-.37a4 4 0 0 1-1.748-1.749c-.189-.37-.308-.841-.371-1.613C5 14.419 5 13.417 5 12v-.5c0-1.178 0-2.012.045-2.668.044-.646.128-1.045.26-1.363a4 4 0 0 1 2.164-2.164c.563-.234 1.31-.296 3.035-.304Z"/>
    </svg>
  );
});

export const BriefcaseFill = /*#__PURE__*/ forwardRef(function BriefcaseFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-briefcase-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M12.138 2c.795 0 1.386-.001 1.897.136a4 4 0 0 1 2.829 2.829c.09.333.12.701.13 1.137.31.043.593.105.86.192a6 6 0 0 1 3.852 3.852c.14.427.213.892.251 1.44a4 4 0 0 1-3.643 3.402c-.147.011-.33.012-.814.012H13v-.2a1 1 0 1 0-2 0v.2H6.5c-.483 0-.667 0-.814-.012a4 4 0 0 1-3.643-3.402c.039-.548.112-1.013.25-1.44a6 6 0 0 1 3.853-3.852c.268-.087.55-.149.86-.192.01-.436.04-.804.13-1.137a4 4 0 0 1 2.829-2.829C10.476 2 11.067 2 11.863 2zM9.01 6h5.98a2.3 2.3 0 0 0-.058-.519 2 2 0 0 0-1.414-1.414C13.295 4.008 12.994 4 12 4s-1.295.008-1.517.068a2 2 0 0 0-1.415 1.414 2.3 2.3 0 0 0-.058.52Z" clip-rule="evenodd"/><path d="M11 17.2V17H6.45c-.416 0-.685 0-.92-.018a6 6 0 0 1-3.524-1.504c.017.984.076 1.725.288 2.376a6 6 0 0 0 3.852 3.852c.906.295 1.986.294 3.655.294H14.2c1.669 0 2.748 0 3.654-.294a6 6 0 0 0 3.852-3.852c.212-.651.271-1.392.288-2.376a6 6 0 0 1-3.523 1.504c-.236.018-.504.018-.921.018H13v.2a1 1 0 1 1-2 0Z"/>
    </svg>
  );
});

export const Calendar2DateFill = /*#__PURE__*/ forwardRef(function Calendar2DateFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-calendar2-date-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M8 1a1 1 0 0 1 1 1v1.04C9.805 3 10.759 3 11.916 3h.168c1.157 0 2.111 0 2.916.04V2a1 1 0 1 1 2 0v1.305q.35.092.679.228a7 7 0 0 1 3.788 3.788c.214.517.339 1.064.414 1.679H2.12c.074-.615.199-1.162.413-1.679A7 7 0 0 1 6.32 3.533 5 5 0 0 1 7 3.305V2a1 1 0 0 1 1-1Z"/><path d="M2.01 11C2 11.581 2 12.235 2 12.974v.063c0 1.366 0 2.443.06 3.314.06.888.186 1.634.473 2.328a7 7 0 0 0 3.788 3.788c.694.287 1.44.413 2.328.474.87.059 1.948.059 3.314.059h.074c1.366 0 2.443 0 3.314-.06.888-.06 1.634-.186 2.328-.473a7 7 0 0 0 3.788-3.788c.287-.694.413-1.44.474-2.328.059-.87.059-1.947.059-3.314v-.063c0-.74 0-1.393-.01-1.974z"/>
    </svg>
  );
});

export const Calendar3 = /*#__PURE__*/ forwardRef(function Calendar3({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-calendar3', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M8 1a1 1 0 0 1 1 1v1.04C9.805 3 10.759 3 11.916 3h.168c1.157 0 2.111 0 2.916.04V2a1 1 0 1 1 2 0v1.305q.35.092.679.228a7 7 0 0 1 3.788 3.788c.214.517.339 1.064.414 1.679H2.12c.074-.615.199-1.162.413-1.679A7 7 0 0 1 6.32 3.533 5 5 0 0 1 7 3.305V2a1 1 0 0 1 1-1Z"/><path d="M2.01 11C2 11.581 2 12.235 2 12.974v.063c0 1.366 0 2.443.06 3.314.06.888.186 1.634.473 2.328a7 7 0 0 0 3.788 3.788c.694.287 1.44.413 2.328.474.87.059 1.948.059 3.314.059h.074c1.366 0 2.443 0 3.314-.06.888-.06 1.634-.186 2.328-.473a7 7 0 0 0 3.788-3.788c.287-.694.413-1.44.474-2.328.059-.87.059-1.947.059-3.314v-.063c0-.74 0-1.393-.01-1.974z"/>
    </svg>
  );
});

export const CalendarCheck = /*#__PURE__*/ forwardRef(function CalendarCheck({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-calendar-check', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M8 1a1 1 0 0 1 1 1v1.04C9.805 3 10.759 3 11.916 3h.168c1.157 0 2.111 0 2.916.04V2a1 1 0 1 1 2 0v1.305q.35.092.679.228a7 7 0 0 1 3.788 3.788c.318.768.439 1.605.491 2.628.042.813.042 1.802.042 3.025v.063c0 1.366 0 2.443-.06 3.314-.06.888-.186 1.634-.473 2.328a7 7 0 0 1-3.788 3.788c-.694.287-1.44.413-2.328.474-.87.059-1.948.059-3.314.059h-.074c-1.366 0-2.443 0-3.314-.06-.888-.06-1.634-.186-2.328-.473a7 7 0 0 1-3.788-3.788c-.287-.694-.413-1.44-.474-2.328C2 15.481 2 14.404 2 13.037v-.063c0-1.223 0-2.212.042-3.025.052-1.023.173-1.86.49-2.628a7 7 0 0 1 3.79-3.788A5 5 0 0 1 7 3.305V2a1 1 0 0 1 1-1Zm7.814 11.272a1 1 0 1 0-1.128-1.652 15.3 15.3 0 0 0-3.939 3.884l-1.29-1.29a1 1 0 1 0-1.414 1.415l2.174 2.172a1 1 0 0 0 1.575-.21c.987-1.727 2.37-3.19 4.022-4.319Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CalendarDateFill = /*#__PURE__*/ forwardRef(function CalendarDateFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-calendar-date-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M8 1a1 1 0 0 1 1 1v1.04C9.805 3 10.759 3 11.916 3h.168c1.157 0 2.111 0 2.916.04V2a1 1 0 1 1 2 0v1.305q.35.092.679.228a7 7 0 0 1 3.788 3.788c.214.517.339 1.064.414 1.679H2.12c.074-.615.199-1.162.413-1.679A7 7 0 0 1 6.32 3.533 5 5 0 0 1 7 3.305V2a1 1 0 0 1 1-1Z"/><path d="M2.01 11C2 11.581 2 12.235 2 12.974v.063c0 1.366 0 2.443.06 3.314.06.888.186 1.634.473 2.328a7 7 0 0 0 3.788 3.788c.694.287 1.44.413 2.328.474.87.059 1.948.059 3.314.059h.074c1.366 0 2.443 0 3.314-.06.888-.06 1.634-.186 2.328-.473a7 7 0 0 0 3.788-3.788c.287-.694.413-1.44.474-2.328.059-.87.059-1.947.059-3.314v-.063c0-.74 0-1.393-.01-1.974z"/>
    </svg>
  );
});

export const CalendarEvent = /*#__PURE__*/ forwardRef(function CalendarEvent({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-calendar-event', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M9 2a1 1 0 0 0-2 0v1.305a5 5 0 0 0-.679.228A7 7 0 0 0 2.533 7.32c-.214.518-.339 1.065-.413 1.68h19.76c-.074-.615-.199-1.162-.413-1.679a7 7 0 0 0-3.788-3.788A5 5 0 0 0 17 3.305V2a1 1 0 1 0-2 0v1.04C14.195 3 13.241 3 12.084 3h-.168C10.759 3 9.805 3 9 3.04z"/><path fill-rule="evenodd" d="M2 12.974c0-.74 0-1.393.01-1.974h19.98c.01.581.01 1.235.01 1.974v.063c0 1.366 0 2.443-.06 3.314-.06.888-.186 1.634-.473 2.328a7 7 0 0 1-3.788 3.788c-.694.287-1.44.413-2.328.474-.87.059-1.948.059-3.314.059h-.074c-1.366 0-2.443 0-3.314-.06-.888-.06-1.634-.186-2.328-.473a7 7 0 0 1-3.788-3.788c-.287-.694-.413-1.44-.474-2.328C2 15.481 2 14.404 2 13.037zM7 13a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1a1 1 0 0 0-1-1z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CalendarEventFill = /*#__PURE__*/ forwardRef(function CalendarEventFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-calendar-event-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M9 2a1 1 0 0 0-2 0v1.305a5 5 0 0 0-.679.228A7 7 0 0 0 2.533 7.32c-.214.518-.339 1.065-.413 1.68h19.76c-.074-.615-.199-1.162-.413-1.679a7 7 0 0 0-3.788-3.788A5 5 0 0 0 17 3.305V2a1 1 0 1 0-2 0v1.04C14.195 3 13.241 3 12.084 3h-.168C10.759 3 9.805 3 9 3.04z"/><path fill-rule="evenodd" d="M2 12.974c0-.74 0-1.393.01-1.974h19.98c.01.581.01 1.235.01 1.974v.063c0 1.366 0 2.443-.06 3.314-.06.888-.186 1.634-.473 2.328a7 7 0 0 1-3.788 3.788c-.694.287-1.44.413-2.328.474-.87.059-1.948.059-3.314.059h-.074c-1.366 0-2.443 0-3.314-.06-.888-.06-1.634-.186-2.328-.473a7 7 0 0 1-3.788-3.788c-.287-.694-.413-1.44-.474-2.328C2 15.481 2 14.404 2 13.037zM7 13a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1a1 1 0 0 0-1-1z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CameraVideoFill = /*#__PURE__*/ forwardRef(function CameraVideoFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-camera-video-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M13 4a5 5 0 0 1 4.704 3.302l.366-.307C20.022 5.355 23 6.743 23 9.292v5.416c0 2.55-2.978 3.937-4.93 2.297l-.366-.307A5 5 0 0 1 13 20H6a5 5 0 0 1-5-5V9a5 5 0 0 1 5-5zm5.001 9.915V10.08a1 1 0 0 1 .356-.714l1-.84A1 1 0 0 1 21 9.292v5.416a1 1 0 0 1-1.643.766l-1-.84a1 1 0 0 1-.356-.72Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CarFrontFill = /*#__PURE__*/ forwardRef(function CarFrontFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-car-front-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <g clip-path="url(#icon-gllkatnwu-a)"><path fill-rule="evenodd" d="M8.136 4h7.728c.795 0 1.394 0 1.956.167a4 4 0 0 1 1.36.712c.457.367.798.86 1.25 1.514l1.582 2.285c.275.397.483.697.634 1.03l.001.004.184-.031a1 1 0 1 1 .338 1.971l-.17.029V19a3 3 0 0 1-6 0q-1.45.001-2.906.005c-2.362.005-4.729.01-7.093-.002A3 3 0 0 1 1 19v-7.32l-.17-.028a1 1 0 0 1 .34-1.971l.182.031.002-.003c.15-.334.358-.634.634-1.031L3.57 6.393c.452-.654.793-1.147 1.25-1.514a4 4 0 0 1 1.36-.712C6.74 3.999 7.34 4 8.136 4Zm12.371 6.019c-2.517.306-5.416.481-8.507.481s-5.99-.175-8.507-.481q.076-.113.183-.266L5.14 7.637c.558-.807.73-1.037.93-1.197a2 2 0 0 1 .68-.357C6.997 6.01 7.284 6 8.265 6h7.47c.981 0 1.268.01 1.514.083a2 2 0 0 1 .68.357c.2.16.372.39.93 1.197l1.465 2.116q.107.153.183.266ZM4.902 13.735a1 1 0 0 1 1.063-.933q.586.04 1.188.07a1 1 0 1 1-.106 1.998q-.614-.033-1.212-.072a1 1 0 0 1-.933-1.063Zm13.263 1.063a1 1 0 0 0-.13-1.996 98 98 0 0 1-1.188.07 1 1 0 0 0 .106 1.998q.614-.033 1.212-.072Z" clip-rule="evenodd"/></g><defs><clipPath id="icon-gllkatnwu-a"><path d="M0 0h24v24H0z"/></clipPath></defs>
    </svg>
  );
});

export const CaretDownFill = /*#__PURE__*/ forwardRef(function CaretDownFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-caret-down-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.925 14.673a21.4 21.4 0 0 0 3.88-4.08 1 1 0 0 0-.881-1.59 52 52 0 0 1-7.848 0 1 1 0 0 0-.881 1.59 21.4 21.4 0 0 0 3.88 4.08 1.47 1.47 0 0 0 1.85 0Z"/>
    </svg>
  );
});

export const CaretRightFill = /*#__PURE__*/ forwardRef(function CaretRightFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-caret-right-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M14.673 12.925a21.4 21.4 0 0 1-4.08 3.88 1 1 0 0 1-1.59-.881 52 52 0 0 0 0-7.848 1 1 0 0 1 1.59-.881 21.4 21.4 0 0 1 4.08 3.88 1.47 1.47 0 0 1 0 1.85Z"/>
    </svg>
  );
});

export const CaretUpFill = /*#__PURE__*/ forwardRef(function CaretUpFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-caret-up-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.925 9.327a21.4 21.4 0 0 1 3.88 4.08 1 1 0 0 1-.881 1.59 52 52 0 0 0-7.848 0 1 1 0 0 1-.881-1.59 21.4 21.4 0 0 1 3.88-4.08 1.47 1.47 0 0 1 1.85 0Z"/>
    </svg>
  );
});

export const CartFill = /*#__PURE__*/ forwardRef(function CartFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cart-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M4.305 4.02C4.056 4 3.732 4 3.225 4H2a1 1 0 1 1 0-2h1.26c.462 0 .864 0 1.198.026.355.027.707.087 1.054.245A3 3 0 0 1 6.79 3.38c.207.321.316.662.393 1.01.072.326.13.724.194 1.181l.07.487 11.163.774a14 14 0 0 1 1.064.099c.319.049.656.133.975.33.462.284.818.711 1.016 1.216.137.35.159.697.15 1.02-.009.3-.049.661-.093 1.063l-.1.896c-.108.973-.195 1.761-.317 2.398-.125.657-.299 1.23-.62 1.754a5 5 0 0 1-2.144 1.92c-.556.26-1.145.37-1.812.422-.646.05-1.438.05-2.417.05H10.74c-.462 0-.864 0-1.198-.026-.354-.027-.707-.087-1.054-.245A3 3 0 0 1 7.21 16.62c-.207-.322-.316-.662-.393-1.01-.072-.327-.13-.725-.194-1.182L5.584 7.162l-.005-.04-.176-1.233a16 16 0 0 0-.173-1.067c-.051-.23-.094-.317-.123-.362a1 1 0 0 0-.426-.37c-.048-.022-.14-.052-.376-.07Z"/><path d="M7 21a2 2 0 1 1 4 0 2 2 0 0 1-4 0Z"/><path d="M16 21a2 2 0 1 1 4 0 2 2 0 0 1-4 0Z"/>
    </svg>
  );
});

export const CashStack = /*#__PURE__*/ forwardRef(function CashStack({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cash-stack', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M8 12a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z"/><path fill-rule="evenodd" d="M5.161 4H18.84c.527 0 .982 0 1.356.03.395.033.789.104 1.167.297a3 3 0 0 1 1.311 1.311c.193.378.264.772.296 1.167.031.375.031.83.031 1.356v7.678c0 .527 0 .981-.03 1.356-.033.395-.104.789-.297 1.167a3 3 0 0 1-1.311 1.311c-.378.193-.772.264-1.167.296-.375.031-.83.031-1.356.031H5.16c-.527 0-.981 0-1.356-.03-.395-.033-.789-.104-1.167-.297a3 3 0 0 1-1.311-1.311c-.193-.378-.264-.772-.296-1.167C1 16.82 1 16.365 1 15.839V8.16c0-.527 0-.981.03-1.356.033-.395.104-.789.297-1.167a3 3 0 0 1 1.311-1.311c.378-.193.772-.264 1.167-.296C4.18 4 4.635 4 5.161 4ZM3 10v4c.459 0 .86.003 1.195.03.395.033.789.104 1.167.297a3 3 0 0 1 1.311 1.311c.193.378.264.772.296 1.167.028.336.03.736.031 1.195h10c0-.459.003-.86.03-1.195.033-.395.104-.789.297-1.167a3 3 0 0 1 1.311-1.311c.378-.193.772-.264 1.167-.296.336-.028.736-.03 1.195-.031v-4c-.459 0-.86-.003-1.195-.03-.395-.033-.789-.104-1.167-.297a3 3 0 0 1-1.311-1.311c-.193-.378-.264-.772-.296-1.167A16 16 0 0 1 17 6H7c0 .459-.003.86-.03 1.195-.033.395-.104.789-.297 1.167a3 3 0 0 1-1.311 1.311c-.378.193-.772.264-1.167.296C3.859 9.997 3.459 10 3 10Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const ChatLeftQuoteFill = /*#__PURE__*/ forwardRef(function ChatLeftQuoteFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-chat-left-quote-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M16.2 2c.824 0 1.502-.001 2.052.044.562.046 1.08.144 1.564.392l.276.154a4 4 0 0 1 1.473 1.594l.085.183c.186.432.266.89.306 1.381.045.55.044 1.228.044 2.052v4.4c0 .824.001 1.502-.044 2.052-.04.492-.12.95-.306 1.38l-.085.184a4 4 0 0 1-1.473 1.594l-.276.154c-.485.248-1.002.346-1.564.392-.55.045-1.228.044-2.052.044h-2.848l-4.727 3.781A1.001 1.001 0 0 1 7 21v-3.004c-.475-.003-.891-.01-1.252-.04-.492-.04-.95-.12-1.38-.306l-.184-.085a4 4 0 0 1-1.594-1.473l-.154-.276c-.248-.485-.346-1.002-.392-1.564C1.999 13.702 2 13.024 2 12.2V7.8c0-.824-.001-1.502.044-2.052.046-.562.144-1.08.392-1.564l.154-.276a4 4 0 0 1 1.594-1.472l.183-.086c.432-.186.89-.266 1.381-.306C6.298 1.999 6.976 2 7.8 2zM9.4 6.5A3.4 3.4 0 0 0 6 9.9V11a2.5 2.5 0 0 0 2.5 2.5H9a2 2 0 1 0 0-4h-.941a1.4 1.4 0 0 1 1.341-1 1 1 0 0 0 0-2Zm7 0A3.4 3.4 0 0 0 13 9.9V11a2.5 2.5 0 0 0 2.5 2.5h.5a2 2 0 1 0 0-4h-.941a1.4 1.4 0 0 1 1.341-1 1 1 0 0 0 0-2Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CheckCircleFill = /*#__PURE__*/ forwardRef(function CheckCircleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-check-circle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M1.85 12C1.85 6.394 6.394 1.85 12 1.85S22.15 6.394 22.15 12 17.606 22.15 12 22.15 1.85 17.606 1.85 12Zm14.214-1.328a1 1 0 1 0-1.128-1.652l-.101.07a16 16 0 0 0-4.174 4.168l-1.454-1.453a1 1 0 0 0-1.414 1.415l2.341 2.339a1 1 0 0 0 1.575-.211 14 14 0 0 1 4.254-4.607z" clip-rule="evenodd"/>
    </svg>
  );
});

export const ChevronDown = /*#__PURE__*/ forwardRef(function ChevronDown({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-chevron-down', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.925 14.673a21.4 21.4 0 0 0 3.88-4.08 1 1 0 0 0-.881-1.59 52 52 0 0 1-7.848 0 1 1 0 0 0-.881 1.59 21.4 21.4 0 0 0 3.88 4.08 1.47 1.47 0 0 0 1.85 0Z"/>
    </svg>
  );
});

export const ChevronLeft = /*#__PURE__*/ forwardRef(function ChevronLeft({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-chevron-left', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M9.327 12.925a21.4 21.4 0 0 0 4.08 3.88 1 1 0 0 0 1.59-.881 52 52 0 0 1 0-7.848 1 1 0 0 0-1.59-.881 21.4 21.4 0 0 0-4.08 3.88 1.47 1.47 0 0 0 0 1.85Z"/>
    </svg>
  );
});

export const ChevronRight = /*#__PURE__*/ forwardRef(function ChevronRight({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-chevron-right', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M14.673 12.925a21.4 21.4 0 0 1-4.08 3.88 1 1 0 0 1-1.59-.881 52 52 0 0 0 0-7.848 1 1 0 0 1 1.59-.881 21.4 21.4 0 0 1 4.08 3.88 1.47 1.47 0 0 1 0 1.85Z"/>
    </svg>
  );
});

export const Clipboard = /*#__PURE__*/ forwardRef(function Clipboard({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-clipboard', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M10 1h-.093c-.369 0-.731-.001-1.054.085a2.5 2.5 0 0 0-1.768 1.768 2 2 0 0 0-.054.284 4.4 4.4 0 0 0-1.3.408A5 5 0 0 0 3.544 5.73c-.302.592-.428 1.232-.487 1.961C3 8.4 3 9.273 3 10.357v5.286c0 1.084 0 1.958.058 2.666.06.728.185 1.369.487 1.96a5 5 0 0 0 2.185 2.186c.592.302 1.233.428 1.961.487C8.4 23 9.273 23 10.357 23h3.286c1.084 0 1.958 0 2.666-.058.729-.06 1.369-.185 1.961-.487a5 5 0 0 0 2.185-2.185c.302-.592.428-1.233.487-1.961C21 17.6 21 16.727 21 15.643v-5.286c0-1.084 0-1.958-.058-2.666-.06-.729-.185-1.369-.487-1.961a5 5 0 0 0-2.185-2.185 4.4 4.4 0 0 0-1.3-.408 2 2 0 0 0-.055-.284 2.5 2.5 0 0 0-1.768-1.768C14.824 1 14.462 1 14.093 1zm-.63 2.017c-.003.001.022-.007.129-.012C9.61 3 9.759 3 10 3h4c.242 0 .39 0 .501.005.107.005.132.013.128.012a.5.5 0 0 1 .354.354c-.001-.004.007.02.012.128C15 3.61 15 3.759 15 4v.038c0 .227 0 .367-.006.472-.005.1-.012.123-.011.12a.5.5 0 0 1-.354.353c.004-.001-.021.007-.128.012C14.39 5 14.241 5 14 5h-4c-.242 0-.39 0-.501-.005-.107-.005-.132-.013-.128-.012a.5.5 0 0 1-.354-.354c.001.004-.006-.02-.011-.12A11 11 0 0 1 9 4.04V4c0-.242 0-.39.005-.501a1 1 0 0 1 .012-.129.5.5 0 0 1 .354-.353Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Clipboard2DataFill = /*#__PURE__*/ forwardRef(function Clipboard2DataFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-clipboard2-data-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M9.907 1h4.186c.369 0 .731-.001 1.054.085a2.5 2.5 0 0 1 1.768 1.768q.036.138.054.284a4.4 4.4 0 0 1 1.301.408 5 5 0 0 1 2.185 2.185c.302.593.428 1.233.487 1.962.058.707.058 1.582.058 2.665v5.286c0 1.084 0 1.958-.058 2.666-.06.729-.185 1.369-.487 1.961a5 5 0 0 1-2.185 2.185c-.592.302-1.232.428-1.961.487C15.6 23 14.727 23 13.643 23h-3.286c-1.084 0-1.958 0-2.666-.058-.728-.06-1.369-.185-1.96-.487a5 5 0 0 1-2.186-2.185c-.302-.592-.428-1.232-.487-1.961C3 17.6 3 16.727 3 15.643v-5.286c0-1.083 0-1.958.058-2.665.06-.73.185-1.37.487-1.962A5 5 0 0 1 5.73 3.545a4.4 4.4 0 0 1 1.3-.408q.018-.146.055-.284a2.5 2.5 0 0 1 1.768-1.768C9.176 1 9.538 1 9.907 1Zm-.408 2.006c-.107.004-.132.012-.128.011a.5.5 0 0 0-.354.354s-.007.028-.012.128C9 3.61 9 3.759 9 4v.038c0 .228 0 .367.006.472.005.1.012.123.011.12a.5.5 0 0 0 .354.353.6.6 0 0 0 .128.012C9.61 5 9.759 5 10 5h4c.242 0 .39 0 .501-.005.107-.005.132-.013.128-.012a.5.5 0 0 0 .354-.353c-.001.003.006-.02.011-.12.005-.105.006-.244.006-.472V4c0-.241 0-.39-.005-.501-.005-.107-.013-.132-.012-.128a.5.5 0 0 0-.354-.354c.004.001-.021-.007-.128-.011C14.39 3 14.241 3 14 3h-4c-.242 0-.39 0-.501.006ZM8 10a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2zm3 0a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2zm-3 5a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2zm3 0a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2z" clip-rule="evenodd"/>
    </svg>
  );
});

export const ClipboardCheck = /*#__PURE__*/ forwardRef(function ClipboardCheck({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-clipboard-check', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M9.907 1h4.186c.369 0 .731-.001 1.054.085a2.5 2.5 0 0 1 1.768 1.768q.036.138.054.284a4.4 4.4 0 0 1 1.301.408 5 5 0 0 1 2.185 2.185c.302.593.428 1.233.487 1.962.058.707.058 1.582.058 2.665v5.286c0 1.084 0 1.958-.058 2.666-.06.729-.185 1.369-.487 1.961a5 5 0 0 1-2.185 2.185c-.592.302-1.232.428-1.961.487C15.6 23 14.727 23 13.643 23h-3.286c-1.084 0-1.958 0-2.666-.058-.728-.06-1.369-.185-1.96-.487a5 5 0 0 1-2.186-2.185c-.302-.592-.428-1.232-.487-1.961C3 17.6 3 16.727 3 15.643v-5.286c0-1.083 0-1.958.058-2.665.06-.73.185-1.37.487-1.962A5 5 0 0 1 5.73 3.545a4.4 4.4 0 0 1 1.3-.408q.018-.146.055-.284a2.5 2.5 0 0 1 1.768-1.768C9.176 1 9.538 1 9.907 1Zm-.408 2.006c-.107.004-.132.012-.128.011a.5.5 0 0 0-.354.354s-.007.028-.012.128C9 3.61 9 3.759 9 4v.038c0 .228 0 .367.006.472.005.1.012.123.011.12a.5.5 0 0 0 .354.353.6.6 0 0 0 .128.012C9.61 5 9.759 5 10 5h4c.242 0 .39 0 .501-.005.107-.005.132-.013.128-.012a.5.5 0 0 0 .354-.353c-.001.003.006-.02.011-.12.005-.105.006-.244.006-.472V4c0-.241 0-.39-.005-.501-.005-.107-.013-.132-.012-.128a.5.5 0 0 0-.354-.354c.004.001-.021-.007-.128-.011C14.39 3 14.241 3 14 3h-4c-.242 0-.39 0-.501.006Zm6.964 8.89a1 1 0 0 0-1.128-1.653 16 16 0 0 0-4.174 4.169l-1.454-1.453a1 1 0 1 0-1.414 1.415l2.342 2.338a1 1 0 0 0 1.574-.21 14 14 0 0 1 4.254-4.607Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Clock = /*#__PURE__*/ forwardRef(function Clock({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-clock', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M1.85 12C1.85 6.394 6.394 1.85 12 1.85c5.605 0 10.15 4.544 10.15 10.15S17.605 22.15 12 22.15 1.85 17.606 1.85 12ZM13 7.9a1 1 0 1 0-2 0v4.917c0 .512.261.99.694 1.265l2.812 1.79a1 1 0 1 0 1.074-1.688L13 12.542z" clip-rule="evenodd"/>
    </svg>
  );
});

export const ClockFill = /*#__PURE__*/ forwardRef(function ClockFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-clock-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M1.85 12C1.85 6.394 6.394 1.85 12 1.85c5.605 0 10.15 4.544 10.15 10.15S17.605 22.15 12 22.15 1.85 17.606 1.85 12ZM13 7.9a1 1 0 1 0-2 0v4.917c0 .512.261.99.694 1.265l2.812 1.79a1 1 0 1 0 1.074-1.688L13 12.542z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CloudArrowUpFill = /*#__PURE__*/ forwardRef(function CloudArrowUpFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cloud-arrow-up-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M19.127 5.986a7.503 7.503 0 0 0-13.613.778c-.15.375-.26.65-.343.848a7 7 0 0 1-.12.27l-.003.004a.3.3 0 0 1-.046.055l-.054.038q-.09.062-.271.177c-.244.154-.593.37-1.068.665A5.5 5.5 0 0 0 6.5 19H7v-.541a3 3 0 0 1-1.31-4.742 22 22 0 0 1 3.985-3.742 3.94 3.94 0 0 1 4.65 0 22 22 0 0 1 3.986 3.741A3 3 0 0 1 17 18.46v.521A6.5 6.5 0 0 0 20.176 7.14a56 56 0 0 1-.63-.44l-.022-.017a.4.4 0 0 1-.046-.052l-.006-.009-.002-.003-.075-.132z"/><path d="M10.855 11.59a1.94 1.94 0 0 1 2.29 0 20 20 0 0 1 3.625 3.403 1 1 0 0 1-1.54 1.275A18 18 0 0 0 13 14.02V21a1 1 0 1 1-2 0v-6.98a18 18 0 0 0-2.23 2.248 1 1 0 0 1-1.54-1.275 20 20 0 0 1 3.625-3.402Z"/>
    </svg>
  );
});

export const CloudFill = /*#__PURE__*/ forwardRef(function CloudFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cloud-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.5 4a7.5 7.5 0 0 1 6.965 4.715A6.5 6.5 0 0 1 16.5 21h-10a5.5 5.5 0 0 1-1.383-10.824A7.5 7.5 0 0 1 7.434 5.97 7.47 7.47 0 0 1 12.5 4Z"/>
    </svg>
  );
});

export const CloudLightningRainFill = /*#__PURE__*/ forwardRef(function CloudLightningRainFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cloud-lightning-rain-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.5 2a7.5 7.5 0 0 1 6.965 4.715 6.502 6.502 0 0 1-1.963 12.209 3.38 3.38 0 0 0-.01-3.27c-.573-1.033-1.57-1.608-2.548-1.767l-.198-.032.795-1.168a3 3 0 0 0-4.962-3.374l-3.041 4.473a3.38 3.38 0 0 0-.204 3.572A3.5 3.5 0 0 0 9.305 19H6.5A5.5 5.5 0 0 1 5.117 8.176 7.5 7.5 0 0 1 7.434 3.97 7.47 7.47 0 0 1 12.5 2Z"/><path d="M13.887 11.562a1 1 0 1 0-1.654-1.124l-3.052 4.488A1.38 1.38 0 0 0 9.09 16.4a1.55 1.55 0 0 0 1.124.772l3.23.524-2.87 3.69a1 1 0 1 0 1.58 1.228l3.477-4.471.022-.03a1.38 1.38 0 0 0 .09-1.488 1.55 1.55 0 0 0-1.119-.764l-3.297-.534z"/>
    </svg>
  );
});

export const CloudMoonFill = /*#__PURE__*/ forwardRef(function CloudMoonFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cloud-moon-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M16.5 1a6.5 6.5 0 0 0-6.2 4.539q.395-.039.799-.039a8.13 8.13 0 0 1 7.31 4.566 7.3 7.3 0 0 1 2.341 2.351A6.5 6.5 0 0 0 23 7.5v-.041a1 1 0 0 0-1.5-.86 3 3 0 0 1-4.098-4.098 1 1 0 0 0-.86-1.5zm-6.053 6.283q.323-.033.653-.033a6.385 6.385 0 0 1 5.945 4.053 5.517 5.517 0 0 1-2.478 10.447H5.9a4.65 4.65 0 0 1-1.097-9.17 6.39 6.39 0 0 1 5.644-5.297Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CloudRainFill = /*#__PURE__*/ forwardRef(function CloudRainFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cloud-rain-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.5 2a7.5 7.5 0 0 1 6.965 4.715 6.502 6.502 0 0 1-.504 11.803A3 3 0 0 0 18.6 17.5c.255-.441.401-.954.401-1.5v-2a3 3 0 0 0-5.529-1.615A3 3 0 0 0 12 12c-.535 0-1.037.14-1.471.385A3 3 0 0 0 5 14v2c0 .546.146 1.059.401 1.5a3 3 0 0 0-.394 1.295 5.502 5.502 0 0 1 .11-10.62A7.5 7.5 0 0 1 7.434 3.97 7.47 7.47 0 0 1 12.5 2Z"/><path d="M9 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z"/><path d="M17 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z"/><path d="M13 15a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z"/><path d="M9 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z"/><path d="M17 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z"/><path d="M13 20a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z"/>
    </svg>
  );
});

export const CloudSnowFill = /*#__PURE__*/ forwardRef(function CloudSnowFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cloud-snow-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M19.465 6.715a7.502 7.502 0 0 0-14.348 1.46 5.502 5.502 0 0 0-.11 10.62A3 3 0 0 1 5.763 17 3 3 0 0 1 5 15.001V15a3 3 0 0 1 5.895-.79 3 3 0 0 1 2.21 0A3.001 3.001 0 0 1 19 15v.001a3 3 0 0 1-1.34 2.5c.425.282.774.671 1.01 1.128a6.503 6.503 0 0 0 .795-11.914Z"/><path d="M8 14a1 1 0 0 1 1 1v.001a1 1 0 1 1-2 0V15a1 1 0 0 1 1-1Z"/><path d="M16 14a1 1 0 0 1 1 1v.001a1 1 0 1 1-2 0V15a1 1 0 0 1 1-1Z"/><path d="M12 16a1 1 0 0 1 1 1v.001a1 1 0 1 1-2 0V17a1 1 0 0 1 1-1Z"/><path d="M8 18a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/><path d="M16 19a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/><path d="M12 20a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/>
    </svg>
  );
});

export const CloudSunFill = /*#__PURE__*/ forwardRef(function CloudSunFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cloud-sun-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M10.652 1.025a1 1 0 0 1 .755 1.196l-.023.097a1 1 0 1 1-1.95-.44l.022-.098a1 1 0 0 1 1.196-.755Zm2.945 6.052a6.39 6.39 0 0 0-6.297 5.33 4.651 4.651 0 0 0 1.097 9.17h8.667A5.517 5.517 0 0 0 19.54 11.13a6.385 6.385 0 0 0-5.944-4.053ZM5.958 2.38a1 1 0 1 0-1.69 1.068l.053.085a1 1 0 1 0 1.69-1.068zM4.011 7.726a5 5 0 0 1 8.514-2.329l-.11.015a8.14 8.14 0 0 0-6.594 5.655 6.4 6.4 0 0 0-1.056.59 5 5 0 0 1-.754-3.931Zm-.166 4.327a1 1 0 0 1 .116.26 6.4 6.4 0 0 0-1.057 1.328 1 1 0 0 1-.523-1.846l.085-.053a1 1 0 0 1 1.379.311Zm11.865-6.45a1 1 0 0 0-1.405-1.336l-.085.054a1 1 0 0 0-.453 1.007c.671.014 1.322.11 1.943.276Zm-13.49.744a1 1 0 1 0-.44 1.951l.097.022a1 1 0 1 0 .441-1.95z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CollectionFill = /*#__PURE__*/ forwardRef(function CollectionFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-collection-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.543 2.048a3.1 3.1 0 0 0-1.086 0c-.41.073-.789.252-1.226.46L3.835 5.531a12 12 0 0 0-.884.445c-.228.133-.57.359-.768.75a1.72 1.72 0 0 0 0 1.545c.197.392.54.618.768.751.238.14.548.286.884.445l6.396 3.025c.437.207.816.386 1.226.46a3.1 3.1 0 0 0 1.086 0c.41-.074.79-.253 1.226-.46l6.396-3.025c.337-.159.647-.306.884-.445.229-.133.571-.359.768-.75a1.72 1.72 0 0 0 0-1.545c-.197-.392-.54-.618-.768-.751-.237-.14-.547-.286-.884-.445L13.77 2.507c-.437-.207-.816-.386-1.226-.46Z"/><path d="M2.575 11.095a1 1 0 0 1 1.275.378l.063.042c.153.095.382.212.77.409l6.326 3.195c.581.294.7.344.806.364a1 1 0 0 0 .37 0c.106-.02.225-.07.806-.364l6.326-3.195c.389-.197.618-.314.77-.409q.042-.026.063-.042a1 1 0 0 1 1.756.952c-.188.4-.521.637-.758.785-.24.15-.553.309-.892.48l-6.454 3.26c-.438.222-.824.418-1.244.498-.369.07-.747.07-1.115 0-.42-.08-.806-.276-1.245-.498l-6.453-3.26a12 12 0 0 1-.893-.48c-.236-.148-.57-.386-.757-.785a1 1 0 0 1 .48-1.33Z"/><path d="M21.906 16.925a1 1 0 0 0-1.756-.952q-.021.016-.063.042c-.152.095-.381.212-.77.409l-6.326 3.195c-.58.294-.7.343-.806.364a1 1 0 0 1-.37 0c-.106-.02-.225-.07-.806-.364l-6.325-3.195c-.39-.197-.618-.314-.77-.409l-.064-.042a1 1 0 0 0-1.755.952c.187.4.52.637.757.785.24.15.554.309.893.48l6.453 3.26c.439.222.825.418 1.245.498.368.07.746.07 1.115 0 .42-.08.806-.276 1.244-.498l6.454-3.26c.339-.171.652-.33.892-.48.237-.148.57-.386.758-.785Z"/>
    </svg>
  );
});

export const Controller = /*#__PURE__*/ forwardRef(function Controller({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-controller', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M1 11.667A7.667 7.667 0 0 1 8.667 4h6.666A7.667 7.667 0 0 1 23 11.667v5.243a4.09 4.09 0 0 1-7.748 1.829l-.146-.292A2.62 2.62 0 0 0 12.764 17h-1.528c-.992 0-1.898.56-2.342 1.447l-.145.292A4.09 4.09 0 0 1 1 16.909zM15.982 9.19a1 1 0 0 0-1.964-.382v.001a1 1 0 0 0 1.963.382zM9 9a1 1 0 1 0-2 0v1H6a1 1 0 1 0 0 2h1v1a1 1 0 1 0 2 0v-1h1a1 1 0 1 0 0-2H9zm9.982 3.19a1 1 0 0 0-1.963-.38h0a1 1 0 0 0 1.963.382z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Copy = /*#__PURE__*/ forwardRef(function Copy({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-copy', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M13.8 2c-1.668 0-2.748 0-3.654.294a6 6 0 0 0-3.887 3.965l-.113.035a6 6 0 0 0-3.852 3.852C1.999 11.052 2 12.132 2 13.8v.4c0 1.669 0 2.748.294 3.654a6 6 0 0 0 3.852 3.852c.906.295 1.985.294 3.654.294h.4c1.669 0 2.748 0 3.654-.294a6 6 0 0 0 3.887-3.965q.057-.015.113-.035a6 6 0 0 0 3.852-3.852c.295-.906.294-1.985.294-3.654v-.4c0-1.669 0-2.748-.294-3.654a6 6 0 0 0-3.852-3.852C16.948 1.999 15.87 2 14.2 2zM9.909 6c-.512 0-.967 0-1.376.007a4 4 0 0 1 2.232-1.811C11.329 4.012 12.061 4 14 4s2.672.012 3.236.196a4 4 0 0 1 2.568 2.568C19.988 7.329 20 8.061 20 10s-.012 2.672-.196 3.236a4 4 0 0 1-1.81 2.232c.006-.409.006-.863.006-1.375V13.8c0-1.668 0-2.748-.294-3.654a6 6 0 0 0-3.852-3.852C12.948 5.999 11.87 6 10.2 6z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CreditCard2FrontFill = /*#__PURE__*/ forwardRef(function CreditCard2FrontFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-credit-card-2-front-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M15.643 3c1.084 0 1.958 0 2.666.058.729.06 1.369.185 1.961.487a5 5 0 0 1 2.185 2.185c.302.592.428 1.233.487 1.961q.012.15.021.309H1.037l.02-.309c.06-.728.186-1.369.488-1.96A5 5 0 0 1 3.73 3.544c.592-.302 1.233-.428 1.961-.487C6.4 3 7.273 3 8.357 3z"/><path fill-rule="evenodd" d="M23 10H1v3.643c0 1.084 0 1.958.058 2.666.06.729.185 1.369.487 1.961a5 5 0 0 0 2.185 2.185c.592.302 1.233.428 1.961.487C6.4 21 7.273 21 8.357 21h7.286c1.084 0 1.958 0 2.666-.058.729-.06 1.369-.185 1.961-.487a5 5 0 0 0 2.185-2.185c.302-.592.428-1.232.487-1.961C23 15.6 23 14.727 23 13.643zM5.85 12a1 1 0 1 0 0 2h3.3a1 1 0 1 0 0-2z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CupFill = /*#__PURE__*/ forwardRef(function CupFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cup-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M9 2a1 1 0 0 0-2 0v.066c0 .04-.02.08-.055.102A2.12 2.12 0 0 0 6 3.934V4a1 1 0 1 0 2 0v-.066c0-.04.02-.08.055-.102.59-.394.945-1.056.945-1.766z"/><path d="M13 2a1 1 0 1 0-2 0v.066c0 .04-.02.08-.055.102A2.12 2.12 0 0 0 10 3.934V4a1 1 0 1 0 2 0v-.066c0-.04.02-.08.055-.102.59-.394.945-1.056.945-1.766z"/><path d="M17 2a1 1 0 1 0-2 0v.066c0 .04-.02.08-.055.102A2.12 2.12 0 0 0 14 3.934V4a1 1 0 1 0 2 0v-.066c0-.04.02-.08.055-.102.59-.394.945-1.056.945-1.766z"/><path fill-rule="evenodd" d="M7.161 7c-.527 0-.981 0-1.356.03-.395.033-.789.104-1.167.297a3 3 0 0 0-1.311 1.311c-.193.378-.264.772-.296 1.167C3 10.18 3 10.635 3 11.162v2.925c0 .846 0 1.37.06 1.827a7 7 0 0 0 6.026 6.026c.456.06.981.06 1.826.06h.175c.846 0 1.37 0 1.827-.06A7 7 0 0 0 18.709 17H19a4 4 0 0 0 0-8h-.178a2.4 2.4 0 0 0-.149-.362 3 3 0 0 0-1.311-1.311c-.378-.193-.772-.264-1.167-.296A18 18 0 0 0 14.839 7zM19 15h-.004c.004-.26.004-.558.004-.912V11a2 2 0 0 1 0 4Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CursorFill = /*#__PURE__*/ forwardRef(function CursorFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cursor-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M10.364 2.84c-1.354-.338-2.437-.61-3.302-.743-.873-.135-1.68-.16-2.416.129a4.27 4.27 0 0 0-2.42 2.42c-.289.736-.264 1.543-.13 2.416.135.865.406 1.948.744 3.302l1.354 5.417c.293 1.172.52 2.08.716 2.753.186.643.379 1.21.646 1.602 1.62 2.375 5.077 2.503 6.869.255.295-.37.53-.922.763-1.548.245-.658.539-1.546.918-2.693l.007-.022c.147-.444.194-.58.25-.698a2.28 2.28 0 0 1 1.067-1.066c.117-.057.255-.104.698-.25l.022-.008c1.147-.38 2.035-.673 2.693-.918.626-.233 1.178-.468 1.548-.763 2.248-1.792 2.12-5.25-.255-6.87-.392-.266-.96-.46-1.602-.645-.673-.196-1.581-.423-2.753-.716z"/>
    </svg>
  );
});

export const Download = /*#__PURE__*/ forwardRef(function Download({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-download', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M13 4a1 1 0 1 0-2 0v7.322a29 29 0 0 1-1.9-.128 1 1 0 0 0-.9 1.595 16 16 0 0 0 2.727 2.83 1.7 1.7 0 0 0 2.146 0 16 16 0 0 0 2.727-2.83 1 1 0 0 0-.9-1.595q-.948.095-1.9.128z"/><path d="M4 15a1 1 0 1 0-2 0 6 6 0 0 0 6 6h8a6 6 0 0 0 6-6 1 1 0 1 0-2 0 4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/>
    </svg>
  );
});

export const EnvelopeFill = /*#__PURE__*/ forwardRef(function EnvelopeFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-envelope-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M14.044 3H9.956c-1.363 0-2.447 0-3.321.071-.896.074-1.66.227-2.359.583a6 6 0 0 0-2.379 2.19.47.47 0 0 0 .16.644l6.185 3.935c1.62 1.03 2.23 1.403 2.859 1.548a4 4 0 0 0 1.798 0c.63-.145 1.24-.517 2.86-1.548l6.184-3.936a.47.47 0 0 0 .16-.643 6 6 0 0 0-2.379-2.19c-.7-.356-1.463-.51-2.359-.583C16.491 3 15.407 3 14.044 3Z"/><path d="M22.948 8.905a.392.392 0 0 0-.608-.3l-5.668 3.607c-1.402.893-2.317 1.476-3.324 1.708a6 6 0 0 1-2.697 0c-1.006-.232-1.921-.815-3.323-1.708L1.66 8.605a.392.392 0 0 0-.608.3C1 9.73 1 10.702 1 11.872v.172c0 1.363 0 2.447.071 3.321.074.896.227 1.66.583 2.359a6 6 0 0 0 2.622 2.622c.7.356 1.463.51 2.359.583C7.509 21 8.593 21 9.956 21h4.088c1.363 0 2.447 0 3.321-.071.896-.074 1.66-.227 2.359-.583a6 6 0 0 0 2.622-2.622c.356-.7.51-1.463.583-2.359.071-.874.071-1.958.071-3.321v-.172c0-1.17 0-2.143-.052-2.967Z"/>
    </svg>
  );
});

export const ExclamationCircleFill = /*#__PURE__*/ forwardRef(function ExclamationCircleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-exclamation-circle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10S2 17.523 2 12Zm11 4za1 1 0 1 0-2 0v0a1 1 0 1 0 2 0Zm0-3.376v-4a1 1 0 1 0-2 0v4a1 1 0 0 0 2 0Z"/>
    </svg>
  );
});

export const ExclamationTriangle = /*#__PURE__*/ forwardRef(function ExclamationTriangle({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-exclamation-triangle', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M13.782 2.364a4.55 4.55 0 0 0-3.564 0c-.485.206-.97.574-1.425.988-.468.426-.96.956-1.457 1.547C6.342 6.08 5.29 7.56 4.335 9.078s-1.827 3.095-2.453 4.479c-.313.69-.572 1.35-.748 1.939-.17.568-.288 1.155-.253 1.67A4.63 4.63 0 0 0 2.7 20.539c.431.327 1.026.551 1.63.717a17 17 0 0 0 2.18.42c1.618.218 3.562.324 5.49.324 1.93 0 3.874-.106 5.491-.323a17 17 0 0 0 2.18-.42c.605-.167 1.2-.39 1.631-.718a4.63 4.63 0 0 0 1.818-3.373c.035-.515-.084-1.102-.254-1.67a16 16 0 0 0-.747-1.94c-.626-1.383-1.498-2.961-2.453-4.478s-2.007-2.997-3.001-4.18a16 16 0 0 0-1.457-1.546c-.454-.414-.94-.782-1.426-.988ZM13 16.376a1 1 0 1 1-2 0v0a1 1 0 1 1 2 0zM13 13a1 1 0 1 1-2 0V9a1 1 0 1 1 2 0z"/>
    </svg>
  );
});

export const ExclamationTriangleFill = /*#__PURE__*/ forwardRef(function ExclamationTriangleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-exclamation-triangle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M13.782 2.364a4.55 4.55 0 0 0-3.564 0c-.485.206-.97.574-1.425.988-.468.426-.96.956-1.457 1.547C6.342 6.08 5.29 7.56 4.335 9.078s-1.827 3.095-2.453 4.479c-.313.69-.572 1.35-.748 1.939-.17.568-.288 1.155-.253 1.67A4.63 4.63 0 0 0 2.7 20.539c.431.327 1.026.551 1.63.717a17 17 0 0 0 2.18.42c1.618.218 3.562.324 5.49.324 1.93 0 3.874-.106 5.491-.323a17 17 0 0 0 2.18-.42c.605-.167 1.2-.39 1.631-.718a4.63 4.63 0 0 0 1.818-3.373c.035-.515-.084-1.102-.254-1.67a16 16 0 0 0-.747-1.94c-.626-1.383-1.498-2.961-2.453-4.478s-2.007-2.997-3.001-4.18a16 16 0 0 0-1.457-1.546c-.454-.414-.94-.782-1.426-.988ZM13 16.376a1 1 0 1 1-2 0v0a1 1 0 1 1 2 0zM13 13a1 1 0 1 1-2 0V9a1 1 0 1 1 2 0z"/>
    </svg>
  );
});

export const Eye = /*#__PURE__*/ forwardRef(function Eye({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-eye', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M5.848 10.383C4.524 11.72 4 13.23 4 14a1 1 0 1 1-2 0c0-1.417.826-3.407 2.427-5.024C6.069 7.318 8.572 6 12 6s5.93 1.318 7.573 2.976C21.174 10.593 22 12.583 22 14a1 1 0 1 1-2 0c0-.77-.524-2.28-1.848-3.617C16.869 9.088 14.872 8 12 8s-4.87 1.088-6.152 2.383Z"/><path d="M12 10.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/>
    </svg>
  );
});

export const EyeFill = /*#__PURE__*/ forwardRef(function EyeFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-eye-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M5.848 10.383C4.524 11.72 4 13.23 4 14a1 1 0 1 1-2 0c0-1.417.826-3.407 2.427-5.024C6.069 7.318 8.572 6 12 6s5.93 1.318 7.573 2.976C21.174 10.593 22 12.583 22 14a1 1 0 1 1-2 0c0-.77-.524-2.28-1.848-3.617C16.869 9.088 14.872 8 12 8s-4.87 1.088-6.152 2.383Z"/><path d="M12 10.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/>
    </svg>
  );
});

export const EyeSlashFill = /*#__PURE__*/ forwardRef(function EyeSlashFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-eye-slash-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M22.707 2.707a1 1 0 0 0-1.414-1.414l-5.365 5.365C14.782 6.244 13.474 6 12 6 8.572 6 6.07 7.318 4.427 8.976 2.826 10.593 2 12.583 2 14a1 1 0 1 0 2 0c0-.77.524-2.28 1.848-3.617C7.131 9.088 9.128 8 12 8c.852 0 1.625.096 2.323.263l-1.775 1.774a4 4 0 0 0-4.511 4.511l-6.744 6.745a1 1 0 1 0 1.414 1.414z"/><path d="M20.163 9.63a1 1 0 1 0-1.544 1.27C19.611 12.106 20 13.338 20 14a1 1 0 1 0 2 0c0-1.242-.634-2.909-1.837-4.37Z"/><path d="M15.874 15a1 1 0 0 0-1.676-.956l-2.154 2.154A1 1 0 0 0 13 17.874 4 4 0 0 0 15.874 15Z"/>
    </svg>
  );
});

export const FileEarmarkArrowDown = /*#__PURE__*/ forwardRef(function FileEarmarkArrowDown({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-file-earmark-arrow-down', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M13 3.241v-2.24L12.463 1h-2.106C9.273 1 8.4 1 7.691 1.058c-.728.06-1.369.185-1.96.487A5 5 0 0 0 3.544 3.73c-.302.592-.428 1.233-.487 1.961C3 6.4 3 7.273 3 8.357v7.286c0 1.084 0 1.958.058 2.666.06.729.185 1.369.487 1.961a5 5 0 0 0 2.185 2.185c.592.302 1.233.428 1.961.487C8.4 23 9.273 23 10.357 23h3.286c1.084 0 1.958 0 2.666-.058.729-.06 1.369-.185 1.961-.487a5 5 0 0 0 2.185-2.185c.302-.592.428-1.232.487-1.961C21 17.6 21 16.727 21 15.643V9.537L20.999 9h-2.24c-.805 0-1.47 0-2.01-.044-.563-.046-1.08-.145-1.565-.392a4 4 0 0 1-1.748-1.748c-.247-.485-.346-1.002-.392-1.564C13 4.71 13 4.046 13 3.242ZM13 11a1 1 0 1 0-2 0v3.783a9 9 0 0 1-.2-.257 1 1 0 0 0-1.6 1.2 11 11 0 0 0 1.875 1.946 1.47 1.47 0 0 0 1.85 0 11 11 0 0 0 1.875-1.946 1 1 0 0 0-1.6-1.2 9 9 0 0 1-.2.257z" clip-rule="evenodd"/><path d="M15 3.2V1.283q.501.176.956.454c.506.31.93.735 1.544 1.348L18.913 4.5c.615.614 1.04 1.04 1.35 1.545q.278.455.454.956H18.8c-.857 0-1.439 0-1.889-.037-.438-.036-.663-.101-.819-.18a2 2 0 0 1-.874-.875c-.08-.156-.145-.38-.18-.819C15 4.639 15 4.057 15 3.2Z"/>
    </svg>
  );
});

export const FileEarmarkText = /*#__PURE__*/ forwardRef(function FileEarmarkText({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-file-earmark-text', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M13 3.241v-2.24L12.463 1h-2.106C9.273 1 8.4 1 7.691 1.058c-.728.06-1.369.185-1.96.487A5 5 0 0 0 3.544 3.73c-.302.592-.428 1.233-.487 1.961C3 6.4 3 7.273 3 8.357v7.286c0 1.084 0 1.958.058 2.666.06.729.185 1.369.487 1.961a5 5 0 0 0 2.185 2.185c.592.302 1.233.428 1.961.487C8.4 23 9.273 23 10.357 23h3.286c1.084 0 1.958 0 2.666-.058.729-.06 1.369-.185 1.961-.487a5 5 0 0 0 2.185-2.185c.302-.592.428-1.232.487-1.961C21 17.6 21 16.727 21 15.643V9.537L20.999 9h-2.24c-.805 0-1.47 0-2.01-.044-.563-.046-1.08-.145-1.565-.392a4 4 0 0 1-1.748-1.748c-.247-.485-.346-1.002-.392-1.564C13 4.71 13 4.046 13 3.242ZM8 12a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2zm0 4a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2z" clip-rule="evenodd"/><path d="M15 3.2V1.283q.501.176.956.454c.506.31.93.735 1.544 1.348L18.913 4.5c.615.614 1.04 1.04 1.35 1.545q.278.455.454.956H18.8c-.857 0-1.439 0-1.889-.037-.438-.036-.663-.101-.819-.18a2 2 0 0 1-.874-.875c-.08-.156-.145-.38-.18-.819C15 4.639 15 4.057 15 3.2Z"/>
    </svg>
  );
});

export const Film = /*#__PURE__*/ forwardRef(function Film({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-film', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M10.956 2c-1.204 0-2.19 0-3.006.05h-.023l-.292.021c-.896.074-1.66.227-2.359.583a6 6 0 0 0-2.622 2.622c-.356.7-.51 1.463-.583 2.359l-.02.292-.002.023C2 8.766 2 9.752 2 10.956v2.088c0 1.204 0 2.19.05 3.006v.023l.021.292c.074.896.227 1.66.583 2.359a6 6 0 0 0 2.622 2.622c.7.356 1.463.51 2.359.583l.292.02.023.002C8.766 22 9.752 22 10.956 22h2.088c1.204 0 2.19 0 3.006-.05h.023l.292-.021c.896-.074 1.66-.227 2.359-.583a6 6 0 0 0 2.622-2.622c.356-.7.51-1.463.583-2.359l.02-.292.002-.023c.049-.816.049-1.802.049-3.006v-2.088c0-1.204 0-2.19-.05-3.006v-.023l-.021-.292c-.074-.896-.227-1.66-.583-2.359a6 6 0 0 0-2.622-2.622c-.7-.356-1.463-.51-2.359-.583l-.292-.02-.023-.002C15.234 2 14.248 2 13.044 2zM6.184 4.436c.222-.113.48-.201.816-.267V7H4.169a3 3 0 0 1 .267-.816 4 4 0 0 1 1.748-1.748ZM4.011 9H7v2H4c0-.782 0-1.438.011-2ZM4 13h3v2H4.011A118 118 0 0 1 4 13Zm.169 4H7v2.831a3 3 0 0 1-.816-.267 4 4 0 0 1-1.748-1.748A3 3 0 0 1 4.169 17Zm13.647 2.564c-.222.113-.48.201-.816.267V17h2.831a3 3 0 0 1-.267.816 4 4 0 0 1-1.748 1.748ZM19.989 15H17v-2h3c0 .782 0 1.438-.011 2ZM20 11h-3V9h2.989c.01.562.011 1.218.011 2Zm-.169-4H17V4.169c.337.066.594.154.816.267a4 4 0 0 1 1.748 1.748c.113.222.201.48.267.816ZM8.9 11a1 1 0 1 0 0 2h6.2a1 1 0 1 0 0-2z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Folder2 = /*#__PURE__*/ forwardRef(function Folder2({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-folder2', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M9.924 2.108C9.564 1.998 9.184 2 8.806 2h-.449C7.273 2 6.4 2 5.691 2.058c-.728.06-1.369.185-1.961.487A5 5 0 0 0 1.545 4.73c-.302.593-.428 1.233-.487 1.962C1 7.399 1 8.274 1 9.357v5.286c0 1.084 0 1.958.058 2.666.06.729.185 1.369.487 1.961a5 5 0 0 0 2.185 2.185c.592.302 1.233.428 1.961.487C6.4 22 7.273 22 8.357 22h7.286c1.084 0 1.958 0 2.666-.058.729-.06 1.369-.185 1.961-.487a5 5 0 0 0 2.185-2.185c.302-.592.428-1.232.487-1.961C23 16.6 23 15.727 23 14.643v-2.286c0-1.083 0-1.958-.058-2.665-.06-.73-.185-1.37-.487-1.962a5 5 0 0 0-2.185-2.185c-.592-.302-1.232-.427-1.961-.487C17.6 5 16.727 5 15.643 5h-2.359c-.531 0-.589-.01-.626-.021a.5.5 0 0 1-.173-.093c-.03-.024-.07-.067-.365-.51l-.575-.862-.05-.075c-.21-.314-.42-.631-.71-.87a2.5 2.5 0 0 0-.861-.46Z"/>
    </svg>
  );
});

export const FolderPlus = /*#__PURE__*/ forwardRef(function FolderPlus({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-folder-plus', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M8.806 2c.377 0 .758-.001 1.118.108a2.5 2.5 0 0 1 .86.46c.291.24.502.557.71.871l.05.075.576.863c.295.442.335.485.365.51a.5.5 0 0 0 .173.092c.037.011.095.021.626.021h2.359c1.084 0 1.958 0 2.666.058.729.06 1.369.185 1.961.487a5 5 0 0 1 2.185 2.185c.302.593.428 1.233.487 1.962.058.707.058 1.582.058 2.665v2.286c0 1.084 0 1.958-.058 2.666-.06.729-.185 1.369-.487 1.961a5 5 0 0 1-2.185 2.185c-.592.302-1.232.428-1.961.487C17.6 22 16.727 22 15.643 22H8.357c-1.084 0-1.958 0-2.666-.058-.728-.06-1.369-.185-1.961-.487a5 5 0 0 1-2.185-2.185c-.302-.592-.428-1.232-.487-1.961C1 16.6 1 15.727 1 14.643V9.357c0-1.083 0-1.958.058-2.665.06-.73.185-1.37.487-1.962A5 5 0 0 1 3.73 2.545c.592-.302 1.233-.427 1.961-.487C6.4 2 7.273 2 8.357 2zM13 11a1 1 0 1 0-2 0v2H9a1 1 0 1 0 0 2h2v2a1 1 0 1 0 2 0v-2h2a1 1 0 1 0 0-2h-2z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Fullscreen = /*#__PURE__*/ forwardRef(function Fullscreen({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-fullscreen', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M4.488 3.082a19.5 19.5 0 0 1 5.01.188 1 1 0 0 1 .481 1.75L8.75 6.06a23 23 0 0 0-2.69 2.69L5.02 9.98a1 1 0 0 1-1.75-.482 19.5 19.5 0 0 1-.188-5.01 1.555 1.555 0 0 1 1.406-1.406Z"/><path d="M19.515 3.082a19.5 19.5 0 0 0-5.01.188 1 1 0 0 0-.481 1.75l1.229 1.04a23 23 0 0 1 2.69 2.69l1.04 1.23a1 1 0 0 0 1.75-.482 19.5 19.5 0 0 0 .189-5.01 1.555 1.555 0 0 0-1.407-1.406Z"/><path d="M19.512 20.918c-1.662.154-3.346.09-5.01-.188a1 1 0 0 1-.482-1.75l1.23-1.04a23 23 0 0 0 2.69-2.69l1.04-1.23a1 1 0 0 1 1.75.482 19.5 19.5 0 0 1 .188 5.01 1.555 1.555 0 0 1-1.406 1.406Z"/><path d="M4.485 20.918c1.661.154 3.345.09 5.01-.188a1 1 0 0 0 .481-1.75l-1.23-1.04a23 23 0 0 1-2.689-2.69l-1.04-1.23a1 1 0 0 0-1.75.482 19.5 19.5 0 0 0-.189 5.01 1.555 1.555 0 0 0 1.407 1.406Z"/>
    </svg>
  );
});

export const FullscreenExit = /*#__PURE__*/ forwardRef(function FullscreenExit({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-fullscreen-exit', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M8.845 10.252c-1.661.153-3.345.09-5.01-.189a1 1 0 0 1-.481-1.75l1.229-1.04a23 23 0 0 0 2.69-2.69l1.04-1.23a1 1 0 0 1 1.75.482c.279 1.665.342 3.349.189 5.01a1.555 1.555 0 0 1-1.407 1.407Z"/><path d="M20.168 10.063a19.5 19.5 0 0 1-5.01.189 1.555 1.555 0 0 1-1.406-1.407 19.5 19.5 0 0 1 .188-5.01 1 1 0 0 1 1.75-.481l1.04 1.229c.821.97 1.72 1.87 2.69 2.69l1.23 1.04a1 1 0 0 1-.482 1.75Z"/><path d="M20.165 13.937a19.5 19.5 0 0 0-5.01-.189 1.555 1.555 0 0 0-1.407 1.407 19.5 19.5 0 0 0 .189 5.01 1 1 0 0 0 1.75.481l1.04-1.23a23 23 0 0 1 2.69-2.689l1.23-1.04a1 1 0 0 0-.482-1.75Z"/><path d="M3.831 13.937a19.5 19.5 0 0 1 5.01-.189 1.555 1.555 0 0 1 1.407 1.407c.154 1.661.09 3.345-.188 5.01a1 1 0 0 1-1.75.481l-1.04-1.23a23 23 0 0 0-2.69-2.689l-1.23-1.04a1 1 0 0 1 .481-1.75Z"/>
    </svg>
  );
});

export const Gear = /*#__PURE__*/ forwardRef(function Gear({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-gear', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M11.205 2.124a2.6 2.6 0 0 1 1.59 0c.354.114.638.309.889.517.234.196.496.452.79.74l.328.322c.306.3.35.334.387.356q.08.048.171.07c.042.011.098.018.526.022l.46.005c.411.004.777.008 1.08.036.326.03.664.092.995.262.483.249.876.642 1.125 1.125.17.33.232.67.262.994.028.304.032.67.036 1.08l.005.461c.004.428.01.484.021.526q.023.091.07.17c.023.038.058.082.357.388l.323.329c.287.293.543.555.739.79.208.25.403.534.517.888a2.6 2.6 0 0 1 0 1.59c-.114.354-.309.638-.517.889a15 15 0 0 1-.739.789l-.323.33c-.3.305-.334.35-.356.386a.6.6 0 0 0-.07.171c-.011.042-.018.098-.022.526l-.005.46c-.004.411-.008.777-.036 1.08-.03.326-.092.664-.262.995a2.6 2.6 0 0 1-1.125 1.125c-.33.17-.67.232-.994.262-.304.028-.67.032-1.08.036l-.461.005c-.428.004-.484.01-.526.021a.6.6 0 0 0-.17.07c-.038.023-.082.058-.388.357l-.329.323c-.293.287-.555.543-.79.739-.25.208-.534.403-.888.517a2.6 2.6 0 0 1-1.59 0c-.354-.114-.638-.309-.889-.517a14 14 0 0 1-.789-.739l-.33-.323c-.305-.3-.35-.334-.386-.356a.6.6 0 0 0-.171-.07c-.042-.011-.098-.018-.526-.022l-.46-.005a14 14 0 0 1-1.08-.036c-.326-.03-.664-.092-.995-.262a2.6 2.6 0 0 1-1.125-1.125c-.17-.33-.232-.67-.262-.994-.028-.304-.032-.67-.036-1.08l-.005-.461c-.004-.428-.01-.484-.021-.526a.6.6 0 0 0-.07-.17c-.023-.038-.058-.082-.357-.388l-.323-.329a14 14 0 0 1-.739-.79c-.208-.25-.403-.534-.517-.888a2.6 2.6 0 0 1 0-1.59c.114-.354.309-.638.517-.889.196-.234.452-.496.74-.79l.322-.328c.3-.306.334-.35.356-.387a.6.6 0 0 0 .07-.171c.011-.042.018-.098.022-.526l.005-.46c.004-.411.008-.777.036-1.08.03-.326.092-.664.262-.995A2.6 2.6 0 0 1 5.58 4.454c.33-.17.67-.232.994-.262.304-.028.67-.032 1.08-.036l.461-.005c.428-.004.484-.01.526-.021a.6.6 0 0 0 .17-.07c.038-.023.082-.058.388-.357l.329-.323c.293-.287.555-.543.79-.739.25-.208.534-.403.888-.517ZM12 9.9c-1.146 0-2.109.927-2.109 2.1s.963 2.1 2.11 2.1 2.108-.927 2.108-2.1S13.147 9.9 12 9.9Z"/>
    </svg>
  );
});

export const GearFill = /*#__PURE__*/ forwardRef(function GearFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-gear-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M11.205 2.124a2.6 2.6 0 0 1 1.59 0c.354.114.638.309.889.517.234.196.496.452.79.74l.328.322c.306.3.35.334.387.356q.08.048.171.07c.042.011.098.018.526.022l.46.005c.411.004.777.008 1.08.036.326.03.664.092.995.262.483.249.876.642 1.125 1.125.17.33.232.67.262.994.028.304.032.67.036 1.08l.005.461c.004.428.01.484.021.526q.023.091.07.17c.023.038.058.082.357.388l.323.329c.287.293.543.555.739.79.208.25.403.534.517.888a2.6 2.6 0 0 1 0 1.59c-.114.354-.309.638-.517.889a15 15 0 0 1-.739.789l-.323.33c-.3.305-.334.35-.356.386a.6.6 0 0 0-.07.171c-.011.042-.018.098-.022.526l-.005.46c-.004.411-.008.777-.036 1.08-.03.326-.092.664-.262.995a2.6 2.6 0 0 1-1.125 1.125c-.33.17-.67.232-.994.262-.304.028-.67.032-1.08.036l-.461.005c-.428.004-.484.01-.526.021a.6.6 0 0 0-.17.07c-.038.023-.082.058-.388.357l-.329.323c-.293.287-.555.543-.79.739-.25.208-.534.403-.888.517a2.6 2.6 0 0 1-1.59 0c-.354-.114-.638-.309-.889-.517a14 14 0 0 1-.789-.739l-.33-.323c-.305-.3-.35-.334-.386-.356a.6.6 0 0 0-.171-.07c-.042-.011-.098-.018-.526-.022l-.46-.005a14 14 0 0 1-1.08-.036c-.326-.03-.664-.092-.995-.262a2.6 2.6 0 0 1-1.125-1.125c-.17-.33-.232-.67-.262-.994-.028-.304-.032-.67-.036-1.08l-.005-.461c-.004-.428-.01-.484-.021-.526a.6.6 0 0 0-.07-.17c-.023-.038-.058-.082-.357-.388l-.323-.329a14 14 0 0 1-.739-.79c-.208-.25-.403-.534-.517-.888a2.6 2.6 0 0 1 0-1.59c.114-.354.309-.638.517-.889.196-.234.452-.496.74-.79l.322-.328c.3-.306.334-.35.356-.387a.6.6 0 0 0 .07-.171c.011-.042.018-.098.022-.526l.005-.46c.004-.411.008-.777.036-1.08.03-.326.092-.664.262-.995A2.6 2.6 0 0 1 5.58 4.454c.33-.17.67-.232.994-.262.304-.028.67-.032 1.08-.036l.461-.005c.428-.004.484-.01.526-.021a.6.6 0 0 0 .17-.07c.038-.023.082-.058.388-.357l.329-.323c.293-.287.555-.543.79-.739.25-.208.534-.403.888-.517ZM12 9.9c-1.146 0-2.109.927-2.109 2.1s.963 2.1 2.11 2.1 2.108-.927 2.108-2.1S13.147 9.9 12 9.9Z"/>
    </svg>
  );
});

export const GeoAlt = /*#__PURE__*/ forwardRef(function GeoAlt({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-geo-alt', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M12 2c-1.662 0-3.84.576-5.62 2.022-1.818 1.477-3.17 3.819-3.17 7.2 0 3.41 1.616 6.214 3.44 8.14.914.965 1.9 1.73 2.806 2.262.866.508 1.786.876 2.544.876.76 0 1.68-.369 2.545-.876.906-.531 1.892-1.297 2.806-2.263 1.824-1.925 3.439-4.728 3.439-8.139 0-3.381-1.35-5.723-3.17-7.2C15.84 2.576 13.663 2 12 2Zm-3.42 8.79a3.421 3.421 0 1 1 6.842 0 3.421 3.421 0 0 1-6.842 0Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const GeoAltFill = /*#__PURE__*/ forwardRef(function GeoAltFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-geo-alt-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M12 2c-1.662 0-3.84.576-5.62 2.022-1.818 1.477-3.17 3.819-3.17 7.2 0 3.41 1.616 6.214 3.44 8.14.914.965 1.9 1.73 2.806 2.262.866.508 1.786.876 2.544.876.76 0 1.68-.369 2.545-.876.906-.531 1.892-1.297 2.806-2.263 1.824-1.925 3.439-4.728 3.439-8.139 0-3.381-1.35-5.723-3.17-7.2C15.84 2.576 13.663 2 12 2Zm-3.42 8.79a3.421 3.421 0 1 1 6.842 0 3.421 3.421 0 0 1-6.842 0Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Gift = /*#__PURE__*/ forwardRef(function Gift({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-gift', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M6 4.5a3.5 3.5 0 0 1 6-2.45A3.5 3.5 0 0 1 17.663 6H20.5a2.5 2.5 0 0 1 0 5H13V6h1.5A1.5 1.5 0 1 0 13 4.5V6h-2V4.5A1.5 1.5 0 1 0 9.5 6H11v5H3.5a2.5 2.5 0 0 1 0-5h2.837A3.5 3.5 0 0 1 6 4.5Z"/><path d="M4 13h7v9H8.759c-.805 0-1.47 0-2.01-.044-.563-.046-1.08-.145-1.565-.392a4 4 0 0 1-1.748-1.748c-.247-.485-.346-1.002-.392-1.564C3 17.71 3 17.046 3 16.242V14a1 1 0 0 1 1-1Z"/><path d="M13 13v9h2.241c.805 0 1.47 0 2.01-.044.563-.046 1.08-.145 1.565-.392a4 4 0 0 0 1.748-1.748c.247-.485.346-1.002.392-1.564.044-.541.044-1.206.044-2.01V14a1 1 0 0 0-1-1z"/>
    </svg>
  );
});

export const GiftFill = /*#__PURE__*/ forwardRef(function GiftFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-gift-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M6 4.5a3.5 3.5 0 0 1 6-2.45A3.5 3.5 0 0 1 17.663 6H20.5a2.5 2.5 0 0 1 0 5H13V6h1.5A1.5 1.5 0 1 0 13 4.5V6h-2V4.5A1.5 1.5 0 1 0 9.5 6H11v5H3.5a2.5 2.5 0 0 1 0-5h2.837A3.5 3.5 0 0 1 6 4.5Z"/><path d="M4 13h7v9H8.759c-.805 0-1.47 0-2.01-.044-.563-.046-1.08-.145-1.565-.392a4 4 0 0 1-1.748-1.748c-.247-.485-.346-1.002-.392-1.564C3 17.71 3 17.046 3 16.242V14a1 1 0 0 1 1-1Z"/><path d="M13 13v9h2.241c.805 0 1.47 0 2.01-.044.563-.046 1.08-.145 1.565-.392a4 4 0 0 0 1.748-1.748c.247-.485.346-1.002.392-1.564.044-.541.044-1.206.044-2.01V14a1 1 0 0 0-1-1z"/>
    </svg>
  );
});

export const Github = /*#__PURE__*/ forwardRef(function Github({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-github', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M18.247 2.195c-.407-.204-.85-.214-1.198-.18a5 5 0 0 0-1.117.262 10 10 0 0 0-1.893.916q-1.017-.143-2.043-.134-1.024 0-2.037.151a10 10 0 0 0-1.856-.921 4.7 4.7 0 0 0-1.129-.267c-.367-.034-.807-.012-1.216.19-.472.233-.747.645-.907 1a4.1 4.1 0 0 0-.305 1.183 7.7 7.7 0 0 0 .087 2.227A7.3 7.3 0 0 0 4 9.762c.003 1.722.574 3.339 1.964 4.504q1.005.842 2.477 1.279A4.7 4.7 0 0 0 8 17.585v.736a4.7 4.7 0 0 1-1.586.109.8.8 0 0 1-.316-.211 1.2 1.2 0 0 1-.214-.389c-.031-.08-.059-.16-.093-.257l-.024-.07a6 6 0 0 0-.16-.414c-.132-.299-.343-.67-.737-.957l-.008-.006a3.37 3.37 0 0 0-1.82-.626 1 1 0 0 0-.083 1.998c.263.011.517.098.733.25l.018.021a1 1 0 0 1 .067.127c.031.07.062.154.103.27l.02.055c.033.098.075.218.12.335.114.29.283.655.585.993.311.35.72.625 1.251.806a1 1 0 0 0 .2.046A6.7 6.7 0 0 0 8 20.362V21a1 1 0 1 0 2 0v-3.431a2.72 2.72 0 0 1 .524-1.635Q11.225 16 12 16q.774 0 1.477-.066c.344.472.53 1.045.523 1.635V21a1 1 0 1 0 2 0v-3.414a4.7 4.7 0 0 0-.44-2.04q1.47-.436 2.476-1.28c1.39-1.164 1.961-2.78 1.964-4.502a7.3 7.3 0 0 0-.634-3.162 7.6 7.6 0 0 0 .06-2.25 4.3 4.3 0 0 0-.303-1.163c-.146-.333-.407-.759-.876-.993Z"/>
    </svg>
  );
});

export const Globe = /*#__PURE__*/ forwardRef(function Globe({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-globe', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.738 2.176A1 1 0 0 0 12 1.85c5.268 0 9.599 4.014 10.101 9.15h-5.494a15 15 0 0 0-3.869-8.824Z"/><path d="M22.101 13h-5.494a15 15 0 0 1-3.869 8.825 1 1 0 0 1-1.476 0A15 15 0 0 1 7.392 13H1.898c.503 5.136 4.834 9.15 10.102 9.15s9.599-4.014 10.1-9.15Z"/><path d="M1.898 11C2.401 5.864 6.732 1.85 12 1.85a1 1 0 0 0-.739.326A15 15 0 0 0 7.393 11z"/><path d="M12 19.592A13 13 0 0 1 9.4 13h5.2a13 13 0 0 1-2.6 6.592Z"/><path d="M12 4.408A13 13 0 0 0 9.4 11h5.2A13 13 0 0 0 12 4.408Z"/>
    </svg>
  );
});

export const Globe2 = /*#__PURE__*/ forwardRef(function Globe2({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-globe2', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M12 1.85A10.15 10.15 0 0 0 1.85 12c0 5.606 4.544 10.15 10.15 10.15 1.556 0 3.033-.35 4.353-.979a10.2 10.2 0 0 0 4.73-4.638A10.1 10.1 0 0 0 22.15 12 10.15 10.15 0 0 0 12 1.85Zm1.268 8.13c1.851-.894 3.295-2.436 3.842-4.33A8.13 8.13 0 0 1 20.15 12c0 .859-.133 1.685-.378 2.461a2.742 2.742 0 0 0-4.81 2.588 4.1 4.1 0 0 0-.3 2.657A8.1 8.1 0 0 1 12 20.15 8.15 8.15 0 0 1 4.32 9.26q.44.317.928.576a4.12 4.12 0 0 0 2.268 4.746 2.742 2.742 0 1 0 5.143-1.445 4.1 4.1 0 0 0 .608-3.156Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const GraphUp = /*#__PURE__*/ forwardRef(function GraphUp({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-graph-up', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M16.735 3.482c-.068.255-.068.565-.068 1.185V20.4c0 .56 0 .84.109 1.054a1 1 0 0 0 .437.437c.214.109.494.109 1.054.109h.533c1.12 0 1.68 0 2.108-.218a2 2 0 0 0 .874-.874C22 20.48 22 19.92 22 18.8V4.667c0-.62 0-.93-.068-1.185a2 2 0 0 0-1.414-1.414C20.263 2 19.953 2 19.333 2s-.93 0-1.184.068a2 2 0 0 0-1.414 1.414Z"/><path d="M9.333 10.667c0-.62 0-.93.068-1.185a2 2 0 0 1 1.415-1.414C11.07 8 11.38 8 12 8s.93 0 1.184.068A2 2 0 0 1 14.6 9.482c.068.255.068.565.068 1.185V20.4c0 .56 0 .84-.11 1.054a1 1 0 0 1-.436.437c-.214.109-.494.109-1.054.109h-2.134c-.56 0-.84 0-1.054-.109a1 1 0 0 1-.437-.437c-.109-.214-.109-.494-.109-1.054z"/><path d="M2 16.667c0-.62 0-.93.068-1.185a2 2 0 0 1 1.414-1.414C3.737 14 4.047 14 4.667 14s.93 0 1.184.068a2 2 0 0 1 1.414 1.414c.068.255.068.565.068 1.185V20.4c0 .56 0 .84-.109 1.054a1 1 0 0 1-.437.437C6.573 22 6.293 22 5.733 22H5.2c-1.12 0-1.68 0-2.108-.218a2 2 0 0 1-.874-.874C2 20.48 2 19.92 2 18.8z"/>
    </svg>
  );
});

export const GraphUpArrow = /*#__PURE__*/ forwardRef(function GraphUpArrow({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-graph-up-arrow', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M16.735 3.482c-.068.255-.068.565-.068 1.185V20.4c0 .56 0 .84.109 1.054a1 1 0 0 0 .437.437c.214.109.494.109 1.054.109h.533c1.12 0 1.68 0 2.108-.218a2 2 0 0 0 .874-.874C22 20.48 22 19.92 22 18.8V4.667c0-.62 0-.93-.068-1.185a2 2 0 0 0-1.414-1.414C20.263 2 19.953 2 19.333 2s-.93 0-1.184.068a2 2 0 0 0-1.414 1.414Z"/><path d="M9.333 10.667c0-.62 0-.93.068-1.185a2 2 0 0 1 1.415-1.414C11.07 8 11.38 8 12 8s.93 0 1.184.068A2 2 0 0 1 14.6 9.482c.068.255.068.565.068 1.185V20.4c0 .56 0 .84-.11 1.054a1 1 0 0 1-.436.437c-.214.109-.494.109-1.054.109h-2.134c-.56 0-.84 0-1.054-.109a1 1 0 0 1-.437-.437c-.109-.214-.109-.494-.109-1.054z"/><path d="M2 16.667c0-.62 0-.93.068-1.185a2 2 0 0 1 1.414-1.414C3.737 14 4.047 14 4.667 14s.93 0 1.184.068a2 2 0 0 1 1.414 1.414c.068.255.068.565.068 1.185V20.4c0 .56 0 .84-.109 1.054a1 1 0 0 1-.437.437C6.573 22 6.293 22 5.733 22H5.2c-1.12 0-1.68 0-2.108-.218a2 2 0 0 1-.874-.874C2 20.48 2 19.92 2 18.8z"/>
    </svg>
  );
});

export const Grid1x2Fill = /*#__PURE__*/ forwardRef(function Grid1x2Fill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-grid-1x2-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M20.362 2.327c-.378-.193-.772-.264-1.167-.296A18 18 0 0 0 17.839 2H6.16c-.527 0-.981 0-1.356.03-.395.033-.789.104-1.167.297a3 3 0 0 0-1.311 1.311c-.193.378-.264.772-.296 1.167C2 5.18 2 5.635 2 6.161v.678c0 .527 0 .981.03 1.356.033.395.104.789.297 1.167a3 3 0 0 0 1.311 1.311c.378.193.772.264 1.167.296.375.031.83.031 1.356.031H17.84c.527 0 .982 0 1.356-.03.395-.033.789-.104 1.167-.297a3 3 0 0 0 1.311-1.311c.193-.378.264-.772.296-1.167.03-.375.03-.83.03-1.356V6.16c0-.527 0-.981-.03-1.356-.033-.395-.104-.789-.297-1.167a3 3 0 0 0-1.311-1.311Z"/><path d="M20.362 13.327c-.378-.193-.772-.264-1.167-.296C18.82 13 18.365 13 17.839 13H6.16c-.527 0-.981 0-1.356.03-.395.033-.789.104-1.167.297a3 3 0 0 0-1.311 1.311c-.193.378-.264.772-.296 1.167-.03.375-.03.83-.03 1.356v.677c0 .528 0 .982.03 1.357.033.395.104.789.297 1.167a3 3 0 0 0 1.311 1.311c.378.193.772.264 1.167.296.375.031.83.031 1.356.031H17.84c.527 0 .981 0 1.356-.03.395-.033.789-.104 1.167-.297a3 3 0 0 0 1.311-1.311c.193-.378.264-.772.296-1.167.031-.375.031-.83.031-1.356v-.678c0-.527 0-.982-.03-1.356-.033-.395-.104-.789-.297-1.167a3 3 0 0 0-1.311-1.311Z"/>
    </svg>
  );
});

export const Grid3x3GapFill = /*#__PURE__*/ forwardRef(function Grid3x3GapFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-grid-3x3-gap-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M11 2H9.357C8.273 2 7.4 2 6.691 2.058c-.728.06-1.369.185-1.96.487A5 5 0 0 0 2.544 4.73c-.302.592-.428 1.233-.487 1.961C2 7.4 2 8.273 2 9.357V11h9z"/><path d="M2 13v1.643c0 1.084 0 1.958.058 2.666.06.729.185 1.369.487 1.961a5 5 0 0 0 2.185 2.185c.592.302 1.233.428 1.961.487C7.4 22 8.273 22 9.357 22H11v-9z"/><path d="M13 22h1.643c1.084 0 1.958 0 2.666-.058.729-.06 1.369-.185 1.961-.487a5 5 0 0 0 2.185-2.185c.302-.592.428-1.232.487-1.961C22 16.6 22 15.727 22 14.643V13h-9z"/><path d="M22 11V9.357c0-1.084 0-1.958-.058-2.666-.06-.728-.185-1.369-.487-1.96a5 5 0 0 0-2.185-2.186c-.592-.302-1.232-.428-1.961-.487C16.6 2 15.727 2 14.643 2H13v9z"/>
    </svg>
  );
});

export const GridFill = /*#__PURE__*/ forwardRef(function GridFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-grid-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M11 2H9.357C8.273 2 7.4 2 6.691 2.058c-.728.06-1.369.185-1.96.487A5 5 0 0 0 2.544 4.73c-.302.592-.428 1.233-.487 1.961C2 7.4 2 8.273 2 9.357V11h9z"/><path d="M2 13v1.643c0 1.084 0 1.958.058 2.666.06.729.185 1.369.487 1.961a5 5 0 0 0 2.185 2.185c.592.302 1.233.428 1.961.487C7.4 22 8.273 22 9.357 22H11v-9z"/><path d="M13 22h1.643c1.084 0 1.958 0 2.666-.058.729-.06 1.369-.185 1.961-.487a5 5 0 0 0 2.185-2.185c.302-.592.428-1.232.487-1.961C22 16.6 22 15.727 22 14.643V13h-9z"/><path d="M22 11V9.357c0-1.084 0-1.958-.058-2.666-.06-.728-.185-1.369-.487-1.96a5 5 0 0 0-2.185-2.186c-.592-.302-1.232-.428-1.961-.487C16.6 2 15.727 2 14.643 2H13v9z"/>
    </svg>
  );
});

export const HeartFill = /*#__PURE__*/ forwardRef(function HeartFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-heart-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12 3.836C10.147 1.93 7.612 1.605 5.458 2.42A6.925 6.925 0 0 0 1 8.944c0 3.944 2.508 7.208 4.957 9.41a22.7 22.7 0 0 0 3.55 2.613 14 14 0 0 0 1.372.718c.35.155.733.315 1.121.315s.772-.16 1.121-.315c.385-.17.854-.413 1.371-.718a22.7 22.7 0 0 0 3.552-2.614C20.492 16.153 23 12.888 23 8.944a6.92 6.92 0 0 0-4.46-6.52c-2.154-.813-4.688-.49-6.54 1.412Z"/>
    </svg>
  );
});

export const HeartPulseFill = /*#__PURE__*/ forwardRef(function HeartPulseFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-heart-pulse-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M11.237 3.166c-1.75-1.302-3.908-1.454-5.779-.747A6.925 6.925 0 0 0 1 8.944c0 3.944 2.508 7.208 4.956 9.41a22.7 22.7 0 0 0 3.551 2.613 14 14 0 0 0 1.372.718c.192.085.375.157.54.21.14.044.357.105.581.105.299 0 .616-.111.827-.193.258-.1.562-.24.894-.412a20 20 0 0 0 2.375-1.477c1.354-.972 2.877-2.287 4.147-3.884q-.27-.062-.536-.137a11.7 11.7 0 0 1-5.325-3.224l-.353.402A4.168 4.168 0 0 1 7.62 7.748z"/><path d="M21.481 14.232C22.386 12.673 23 10.892 23 8.944a6.92 6.92 0 0 0-4.46-6.52c-1.292-.488-2.721-.567-4.058-.141L9.19 8.987a2.168 2.168 0 0 0 3.334 2.771l1.115-1.274a1 1 0 0 1 1.548.052 9.7 9.7 0 0 0 5.063 3.436q.61.17 1.231.26Z"/>
    </svg>
  );
});

export const HourglassSplit = /*#__PURE__*/ forwardRef(function HourglassSplit({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-hourglass-split', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M9.254 1c-1.296 0-2.34 0-3.132.074-.764.072-1.556.227-2.115.759a3.32 3.32 0 0 0-.987 2.761c.134 1.21.747 2.117 1.485 2.823.69.659 1.544 1.194 2.287 1.66l.084.053c.807.506 1.474.935 1.954 1.422.45.457.67.901.67 1.448s-.22.991-.67 1.448c-.48.487-1.147.916-1.954 1.422l-.084.053c-.743.466-1.598 1.001-2.287 1.66-.738.706-1.351 1.613-1.485 2.823a3.32 3.32 0 0 0 .987 2.761c.559.532 1.351.688 2.115.759C6.913 23 7.958 23 9.254 23h5.492c1.296 0 2.34 0 3.132-.074.764-.071 1.556-.227 2.115-.759a3.32 3.32 0 0 0 .987-2.761c-.134-1.21-.748-2.117-1.485-2.822-.69-.66-1.544-1.195-2.288-1.661l-.083-.053c-.807-.506-1.474-.935-1.954-1.422-.45-.457-.67-.901-.67-1.448s.22-.991.67-1.448c.48-.487 1.147-.916 1.954-1.422l.084-.053c.743-.466 1.598-1.001 2.287-1.66.737-.706 1.351-1.613 1.485-2.823a3.32 3.32 0 0 0-.987-2.761c-.559-.532-1.351-.687-2.115-.759C17.087 1 16.042 1 14.746 1z"/>
    </svg>
  );
});

export const HouseFill = /*#__PURE__*/ forwardRef(function HouseFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-house-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M13.49 2.23a5 5 0 0 0-2.98 0c-.61.19-1.136.525-1.68.963-.529.425-1.133.996-1.88 1.702L4.232 7.46c-.657.62-1.111 1.049-1.443 1.567a5 5 0 0 0-.642 1.488C2 11.113 2 11.737 2 12.64v3.84c0 .942 0 1.61.153 2.185a4.5 4.5 0 0 0 3.182 3.182C5.91 22 6.578 22 7.52 22c.332 0 .674.019.998-.068a2 2 0 0 0 1.414-1.414c.07-.261.069-.549.068-.784V17c0-.503.003-.638.018-.735a1.5 1.5 0 0 1 1.247-1.247c.097-.015.232-.018.735-.018s.638.003.735.018a1.5 1.5 0 0 1 1.247 1.247c.015.097.018.232.018.735v2.734c0 .235-.002.523.068.784a2 2 0 0 0 1.414 1.414c.324.087.666.068.998.068.942 0 1.61 0 2.185-.153a4.5 4.5 0 0 0 3.182-3.182C22 18.09 22 17.422 22 16.48v-3.84c0-.903 0-1.527-.148-2.125a5 5 0 0 0-.642-1.488c-.332-.518-.786-.947-1.443-1.567l-2.716-2.565c-.748-.706-1.352-1.277-1.88-1.702-.545-.438-1.07-.773-1.68-.964Z"/>
    </svg>
  );
});

export const InfoCircle = /*#__PURE__*/ forwardRef(function InfoCircle({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-info-circle', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10S2 17.523 2 12Zm11-3.376a1 1 0 1 0-2 0v.001a1 1 0 1 0 2 0zM13 12a1 1 0 1 0-2 0v4a1 1 0 1 0 2 0z"/>
    </svg>
  );
});

export const InfoCircleFill = /*#__PURE__*/ forwardRef(function InfoCircleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-info-circle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10S2 17.523 2 12Zm11-3.376a1 1 0 1 0-2 0v.001a1 1 0 1 0 2 0zM13 12a1 1 0 1 0-2 0v4a1 1 0 1 0 2 0z"/>
    </svg>
  );
});

export const JournalText = /*#__PURE__*/ forwardRef(function JournalText({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-journal-text', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M13 3.241v-2.24L12.463 1h-2.106C9.273 1 8.4 1 7.691 1.058c-.728.06-1.369.185-1.96.487A5 5 0 0 0 3.544 3.73c-.302.592-.428 1.233-.487 1.961C3 6.4 3 7.273 3 8.357v7.286c0 1.084 0 1.958.058 2.666.06.729.185 1.369.487 1.961a5 5 0 0 0 2.185 2.185c.592.302 1.233.428 1.961.487C8.4 23 9.273 23 10.357 23h3.286c1.084 0 1.958 0 2.666-.058.729-.06 1.369-.185 1.961-.487a5 5 0 0 0 2.185-2.185c.302-.592.428-1.232.487-1.961C21 17.6 21 16.727 21 15.643V9.537L20.999 9h-2.24c-.805 0-1.47 0-2.01-.044-.563-.046-1.08-.145-1.565-.392a4 4 0 0 1-1.748-1.748c-.247-.485-.346-1.002-.392-1.564C13 4.71 13 4.046 13 3.242ZM8 12a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2zm0 4a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2z" clip-rule="evenodd"/><path d="M15 3.2V1.283q.501.176.956.454c.506.31.93.735 1.544 1.348L18.913 4.5c.615.614 1.04 1.04 1.35 1.545q.278.455.454.956H18.8c-.857 0-1.439 0-1.889-.037-.438-.036-.663-.101-.819-.18a2 2 0 0 1-.874-.875c-.08-.156-.145-.38-.18-.819C15 4.639 15 4.057 15 3.2Z"/>
    </svg>
  );
});

export const Laptop = /*#__PURE__*/ forwardRef(function Laptop({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-laptop', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M7.759 3c-.805 0-1.47 0-2.01.044-.563.046-1.08.145-1.565.392a4 4 0 0 0-1.748 1.748c-.247.485-.346 1.002-.392 1.564C2 7.29 2 7.954 2 8.758v6.51A2 2 0 0 0 1 17a4 4 0 0 0 4 4h14a4 4 0 0 0 4-4 2 2 0 0 0-1-1.732v-6.51c0-.804 0-1.469-.044-2.01-.046-.562-.145-1.079-.392-1.564a4 4 0 0 0-1.748-1.748c-.485-.247-1.002-.346-1.564-.392C17.71 3 17.046 3 16.242 3zM4 15h16V8.8c0-.857 0-1.439-.038-1.889-.035-.438-.1-.663-.18-.819a2 2 0 0 0-.874-.874c-.156-.08-.38-.145-.819-.18C17.639 5 17.057 5 16.2 5H7.8c-.857 0-1.439 0-1.889.038-.438.035-.663.1-.819.18a2 2 0 0 0-.874.874c-.08.156-.145.38-.18.819C4 7.361 4 7.943 4 8.8z" clip-rule="evenodd"/>
    </svg>
  );
});

export const LaptopFill = /*#__PURE__*/ forwardRef(function LaptopFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-laptop-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M7.759 3c-.805 0-1.47 0-2.01.044-.563.046-1.08.145-1.565.392a4 4 0 0 0-1.748 1.748c-.247.485-.346 1.002-.392 1.564C2 7.29 2 7.954 2 8.758v6.51A2 2 0 0 0 1 17a4 4 0 0 0 4 4h14a4 4 0 0 0 4-4 2 2 0 0 0-1-1.732v-6.51c0-.804 0-1.469-.044-2.01-.046-.562-.145-1.079-.392-1.564a4 4 0 0 0-1.748-1.748c-.485-.247-1.002-.346-1.564-.392C17.71 3 17.046 3 16.242 3zM4 15h16V8.8c0-.857 0-1.439-.038-1.889-.035-.438-.1-.663-.18-.819a2 2 0 0 0-.874-.874c-.156-.08-.38-.145-.819-.18C17.639 5 17.057 5 16.2 5H7.8c-.857 0-1.439 0-1.889.038-.438.035-.663.1-.819.18a2 2 0 0 0-.874.874c-.08.156-.145.38-.18.819C4 7.361 4 7.943 4 8.8z" clip-rule="evenodd"/>
    </svg>
  );
});

export const LightningCharge = /*#__PURE__*/ forwardRef(function LightningCharge({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-lightning-charge', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M13.176 1.593c.473-.309 1.092-.658 1.764-.582a2.46 2.46 0 0 1 1.924 1.383c.282.58.215 1.267.116 1.855-.105.63-.31 1.446-.564 2.454l-.453 1.799c-.109.434-.176.705-.212.913-.034.197-.023.256-.02.268.025.126.085.23.16.303 0 0 .027.029.186.09.18.068.426.139.836.256l.558.16c.715.203 1.32.376 1.78.557.46.18.963.433 1.292.91.43.626.562 1.415.373 2.146-.144.552-.518.97-.885 1.309-.368.34-.874.73-1.477 1.193l-5.73 4.403c-.78.599-1.418 1.09-1.932 1.418-.473.301-1.09.64-1.756.56a2.46 2.46 0 0 1-1.91-1.388c-.28-.578-.214-1.257-.116-1.84.104-.623.307-1.43.557-2.424l.406-1.613c.109-.434.176-.705.212-.913.033-.198.023-.257.02-.269a.6.6 0 0 0-.16-.303l-.186-.089-.836-.256-.615-.176c-.708-.202-1.307-.373-1.764-.552-.455-.178-.955-.43-1.283-.904a2.63 2.63 0 0 1-.38-2.136c.138-.55.505-.967.866-1.307.362-.342.86-.733 1.452-1.196l5.834-4.573c.785-.616 1.427-1.12 1.943-1.456Z"/>
    </svg>
  );
});

export const LightningChargeFill = /*#__PURE__*/ forwardRef(function LightningChargeFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-lightning-charge-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M13.176 1.593c.473-.309 1.092-.658 1.764-.582a2.46 2.46 0 0 1 1.924 1.383c.282.58.215 1.267.116 1.855-.105.63-.31 1.446-.564 2.454l-.453 1.799c-.109.434-.176.705-.212.913-.034.197-.023.256-.02.268.025.126.085.23.16.303 0 0 .027.029.186.09.18.068.426.139.836.256l.558.16c.715.203 1.32.376 1.78.557.46.18.963.433 1.292.91.43.626.562 1.415.373 2.146-.144.552-.518.97-.885 1.309-.368.34-.874.73-1.477 1.193l-5.73 4.403c-.78.599-1.418 1.09-1.932 1.418-.473.301-1.09.64-1.756.56a2.46 2.46 0 0 1-1.91-1.388c-.28-.578-.214-1.257-.116-1.84.104-.623.307-1.43.557-2.424l.406-1.613c.109-.434.176-.705.212-.913.033-.198.023-.257.02-.269a.6.6 0 0 0-.16-.303l-.186-.089-.836-.256-.615-.176c-.708-.202-1.307-.373-1.764-.552-.455-.178-.955-.43-1.283-.904a2.63 2.63 0 0 1-.38-2.136c.138-.55.505-.967.866-1.307.362-.342.86-.733 1.452-1.196l5.834-4.573c.785-.616 1.427-1.12 1.943-1.456Z"/>
    </svg>
  );
});

export const LockFill = /*#__PURE__*/ forwardRef(function LockFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-lock-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M5.438 8.6C5.63 4.982 8.432 2 12 2s6.369 2.982 6.562 6.6c1.057.605 1.848 1.61 2.227 2.799.173.543.218 1.114.21 1.76-.007.633-.067 1.41-.143 2.382l-.018.241c-.117 1.522-.197 2.55-.578 3.39-.508 1.117-1.397 2.01-2.51 2.476-.467.197-.952.277-1.489.315-.518.037-1.15.037-1.922.037H9.66c-.772 0-1.404 0-1.922-.037-.537-.038-1.022-.119-1.488-.315-1.114-.467-2.003-1.359-2.51-2.476-.382-.84-.461-1.868-.579-3.39l-.018-.241c-.075-.972-.136-1.75-.143-2.382-.008-.647.037-1.217.21-1.76.379-1.189 1.17-2.194 2.227-2.799Zm2.072-.56.129-.009C8.192 8 8.861 8 9.669 8h4.662c.808 0 1.478 0 2.03.031l.129.008C16.075 5.692 14.17 4 12 4S7.925 5.692 7.51 8.04ZM12 12c-1.133 0-1.929.966-1.929 2 0 .69.355 1.351.93 1.714V17a1 1 0 1 0 2 0v-1.286A2.04 2.04 0 0 0 13.928 14c0-1.034-.795-2-1.929-2Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const MoonFill = /*#__PURE__*/ forwardRef(function MoonFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-moon-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10v-.038a1 1 0 0 0-1.846-.53 5.5 5.5 0 1 1-7.586-7.586A1 1 0 0 0 12.038 2z"/>
    </svg>
  );
});

export const MusicNoteBeamed = /*#__PURE__*/ forwardRef(function MusicNoteBeamed({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-music-note-beamed', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M21 7.967 9 12.682V19a4 4 0 1 1-2-3.465V7.863a3 3 0 0 1 1.903-2.792L19.586.874A2.5 2.5 0 0 1 23 3.201V16a4 4 0 1 1-2-3.465z"/>
    </svg>
  );
});

export const PaletteFill = /*#__PURE__*/ forwardRef(function PaletteFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-palette-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M1.487 11.447c.307-5.772 5.277-10.24 11.049-9.932 5.622.3 10.233 4.704 9.983 9.942v.006c-.184 3.448-3.158 6.12-6.605 5.936-.228-.012-.454-.038-.68-.064a9 9 0 0 0-.861-.071c-.464-.007-.675.077-.784.175-.24.215-.235.612-.083.78.678.752.763 1.924.339 2.816-.402.848-1.278 1.522-2.426 1.461-5.773-.307-10.24-5.277-9.932-11.05Zm8.762-4.184a2 2 0 1 1 4 0 2 2 0 0 1-4 0ZM5.479 11a2 2 0 1 1 4 0 2 2 0 0 1-4 0Zm9.244 0a2 2 0 1 1 4 0 2 2 0 0 1-4 0Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const PauseCircle = /*#__PURE__*/ forwardRef(function PauseCircle({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-pause-circle', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M1.85 12C1.85 6.394 6.394 1.85 12 1.85S22.15 6.394 22.15 12 17.606 22.15 12 22.15 1.85 17.606 1.85 12Zm8.568-3.1a1 1 0 0 0-2 0v6.2a1 1 0 1 0 2 0zm5.165 0a1 1 0 1 0-2 0v6.2a1 1 0 1 0 2 0z" clip-rule="evenodd"/>
    </svg>
  );
});

export const PauseCircleFill = /*#__PURE__*/ forwardRef(function PauseCircleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-pause-circle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M1.85 12C1.85 6.394 6.394 1.85 12 1.85S22.15 6.394 22.15 12 17.606 22.15 12 22.15 1.85 17.606 1.85 12Zm8.568-3.1a1 1 0 0 0-2 0v6.2a1 1 0 1 0 2 0zm5.165 0a1 1 0 1 0-2 0v6.2a1 1 0 1 0 2 0z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Pencil = /*#__PURE__*/ forwardRef(function Pencil({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-pencil', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M.85 11C.85 5.394 5.394.85 11 .85S21.15 5.394 21.15 11a10.15 10.15 0 1 1-20.3 0ZM11 6a1 1 0 0 1 .858.487l2.99 5 1.01 1.693a1 1 0 0 1 .142.513v3.234a1 1 0 0 1-2 0V13.97l-.87-1.456-.307-.513H9.177l-.307.513L8 13.97v2.958a1 1 0 1 1-2 0v-3.234a1 1 0 0 1 .142-.513l1.012-1.693 2.988-5A1 1 0 0 1 11 6Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const PencilFill = /*#__PURE__*/ forwardRef(function PencilFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-pencil-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M.85 11C.85 5.394 5.394.85 11 .85S21.15 5.394 21.15 11a10.15 10.15 0 1 1-20.3 0ZM11 6a1 1 0 0 1 .858.487l2.99 5 1.01 1.693a1 1 0 0 1 .142.513v3.234a1 1 0 0 1-2 0V13.97l-.87-1.456-.307-.513H9.177l-.307.513L8 13.97v2.958a1 1 0 1 1-2 0v-3.234a1 1 0 0 1 .142-.513l1.012-1.693 2.988-5A1 1 0 0 1 11 6Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const PencilSquare = /*#__PURE__*/ forwardRef(function PencilSquare({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-pencil-square', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M22.537 3.398a6.9 6.9 0 0 0-2.017-2.004 2.46 2.46 0 0 0-3.079.331l-9.396 9.45-.047.047c-.2.2-.402.403-.554.648a2.5 2.5 0 0 0-.295.691c-.072.28-.079.566-.086.85L7 15.97a1 1 0 0 0 .998 1.025l2.538.004h.068c.293.001.59.002.88-.068.254-.06.497-.161.72-.298.253-.156.462-.367.668-.574h.001l.05-.05 9.322-9.376c.791-.795 1.021-2.067.381-3.098l-.073-.113-.005-.008z"/><path d="M5.184 5.436c.37-.189.842-.308 1.613-.371L10 5a1 1 0 1 0 0-2h-.044c-1.363 0-2.447 0-3.321.071-.896.074-1.66.227-2.359.583a6 6 0 0 0-2.622 2.622c-.356.7-.51 1.463-.583 2.359C1 9.509 1 10.593 1 11.956v2.088c0 1.363 0 2.447.071 3.322.074.895.227 1.659.583 2.358a6 6 0 0 0 2.622 2.622c.7.356 1.463.51 2.359.583C7.509 23 8.593 23 9.956 23h2.088c1.363 0 2.447 0 3.321-.071.896-.074 1.66-.227 2.359-.583a6 6 0 0 0 2.622-2.622c.356-.7.51-1.463.583-2.358.071-.875.071-1.96.071-3.322V14a1 1 0 1 0-2 0c0 1.417 0 2.419-.065 3.203-.063.771-.182 1.243-.371 1.613a4 4 0 0 1-1.748 1.748c-.37.189-.841.308-1.613.371C14.419 21 13.417 21 12 21h-2c-1.417 0-2.419 0-3.203-.065-.771-.063-1.243-.182-1.613-.371a4 4 0 0 1-1.748-1.748c-.189-.37-.308-.841-.371-1.613C3 16.419 3 15.417 3 14v-2c0-1.417 0-2.419.065-3.203.063-.771.182-1.243.371-1.613a4 4 0 0 1 1.748-1.748Z"/>
    </svg>
  );
});

export const PeopleFill = /*#__PURE__*/ forwardRef(function PeopleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-people-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M7.328 2A3.596 3.596 0 0 0 4.5 7.815a6.74 6.74 0 0 0-2.66 2.227 1 1 0 1 0 1.635 1.151 4.7 4.7 0 0 1 3.854-2.002c1.593 0 3 .79 3.855 2.002a1 1 0 0 0 1.635 0 4.7 4.7 0 0 1 3.855-2.002c1.592 0 3 .79 3.854 2.002a1 1 0 1 0 1.635-1.151 6.74 6.74 0 0 0-2.66-2.227 3.596 3.596 0 1 0-5.658 0c-.686.32-1.308.75-1.843 1.27a6.7 6.7 0 0 0-1.844-1.27A3.596 3.596 0 0 0 7.328 2Z"/><path d="M7.328 12.383A3.596 3.596 0 0 0 4.5 18.198a6.74 6.74 0 0 0-2.66 2.226 1 1 0 0 0 1.635 1.152 4.7 4.7 0 0 1 3.854-2.002c1.593 0 3 .789 3.855 2.002a1 1 0 0 0 1.635 0 4.7 4.7 0 0 1 3.855-2.002c1.592 0 3 .789 3.854 2.002a1 1 0 1 0 1.635-1.152 6.74 6.74 0 0 0-2.66-2.226 3.596 3.596 0 1 0-5.658 0 6.7 6.7 0 0 0-1.843 1.27 6.7 6.7 0 0 0-1.844-1.27 3.596 3.596 0 0 0-2.829-5.815Z"/>
    </svg>
  );
});

export const PersonCircle = /*#__PURE__*/ forwardRef(function PersonCircle({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-person-circle', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <g clip-path="url(#icon-b2vgpenrc-a)"><path fill-rule="evenodd" d="M.5 12C.5 5.649 5.649.5 12 .5S23.5 5.649 23.5 12a11.47 11.47 0 0 1-3.456 8.219A11.47 11.47 0 0 1 12 23.5a11.47 11.47 0 0 1-8.044-3.281A11.47 11.47 0 0 1 .5 12Zm8 3c-1.634 0-3.098.85-3.886 2.144q.486.696 1.09 1.288A8.97 8.97 0 0 0 12 21c2.45 0 4.671-.978 6.295-2.568a9 9 0 0 0 1.091-1.288C18.598 15.85 17.135 15 15.5 15zm0-5a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0Z" clip-rule="evenodd"/></g><defs><clipPath id="icon-b2vgpenrc-a"><path d="M0 0h24v24H0z"/></clipPath></defs>
    </svg>
  );
});

export const PersonFill = /*#__PURE__*/ forwardRef(function PersonFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-person-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"/><path d="M8 14a5 5 0 0 0-5 5 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 5 5 0 0 0-5-5z"/>
    </svg>
  );
});

export const PersonHeart = /*#__PURE__*/ forwardRef(function PersonHeart({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-person-heart', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M10.711 14H8a5 5 0 0 0-5 5 3 3 0 0 0 3 3h6.582C11.447 20.936 10 19.113 10 16.653c0-1.005.266-1.899.711-2.653Z"/><path d="M18.614 13.32a3 3 0 0 0-1.617.422c-.516-.314-1.09-.422-1.597-.422-1.67 0-3.4 1.34-3.4 3.333 0 1.802 1.174 3.221 2.194 4.108a9.6 9.6 0 0 0 1.516 1.08c.222.127.43.232.61.309.089.038.183.074.274.102.068.021.224.067.406.067s.338-.046.406-.067q.139-.044.274-.102a6 6 0 0 0 .61-.309 9.6 9.6 0 0 0 1.516-1.08c1.02-.887 2.194-2.306 2.194-4.108 0-2.003-1.74-3.31-3.386-3.333Z"/><path d="M12 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"/>
    </svg>
  );
});

export const Pin = /*#__PURE__*/ forwardRef(function Pin({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-pin', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M15.628 1.97a39 39 0 0 0-7.256 0 2.6 2.6 0 0 0-2.286 3.196l.986 4.093a.47.47 0 0 1-.037.343.94.94 0 0 1-.358.353A5.54 5.54 0 0 0 4 14.698c0 .75.55 1.384 1.292 1.49 1.888.27 3.79.446 5.708.492V21a1 1 0 1 0 2 0v-4.32a49 49 0 0 0 5.708-.492A1.505 1.505 0 0 0 20 14.698a5.54 5.54 0 0 0-2.677-4.743.94.94 0 0 1-.358-.353.47.47 0 0 1-.037-.343l.986-4.093a2.6 2.6 0 0 0-2.286-3.197Z"/>
    </svg>
  );
});

export const PinAngleFill = /*#__PURE__*/ forwardRef(function PinAngleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-pin-angle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M15.788 3.082a2.6 2.6 0 0 0-3.877.644L9.715 7.317a.47.47 0 0 1-.27.217.94.94 0 0 1-.503-.004 5.54 5.54 0 0 0-5.246 1.461 1.504 1.504 0 0 0-.14 1.967 49 49 0 0 0 3.688 4.385L2.775 19.81a1 1 0 1 0 1.415 1.414l4.468-4.468a49 49 0 0 0 4.385 3.688c.599.449 1.437.39 1.966-.14a5.54 5.54 0 0 0 1.461-5.246.94.94 0 0 1-.003-.504.47.47 0 0 1 .216-.269l3.592-2.196a2.6 2.6 0 0 0 .644-3.877 39 39 0 0 0-5.131-5.131Z"/>
    </svg>
  );
});

export const PinFill = /*#__PURE__*/ forwardRef(function PinFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-pin-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M15.628 1.97a39 39 0 0 0-7.256 0 2.6 2.6 0 0 0-2.286 3.196l.986 4.093a.47.47 0 0 1-.037.343.94.94 0 0 1-.358.353A5.54 5.54 0 0 0 4 14.698c0 .75.55 1.384 1.292 1.49 1.888.27 3.79.446 5.708.492V21a1 1 0 1 0 2 0v-4.32a49 49 0 0 0 5.708-.492A1.505 1.505 0 0 0 20 14.698a5.54 5.54 0 0 0-2.677-4.743.94.94 0 0 1-.358-.353.47.47 0 0 1-.037-.343l.986-4.093a2.6 2.6 0 0 0-2.286-3.197Z"/>
    </svg>
  );
});

export const PipFill = /*#__PURE__*/ forwardRef(function PipFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-pip-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M22 15.87v-.035c0-.39 0-.74-.024-1.03a2.5 2.5 0 0 0-.248-.97 2.5 2.5 0 0 0-1.093-1.092 2.5 2.5 0 0 0-.968-.25q-.515-.03-1.03-.023h-4.273c-.39 0-.74 0-1.03.024a2.5 2.5 0 0 0-.969.25 2.5 2.5 0 0 0-1.092 1.092 2.5 2.5 0 0 0-.25.967c-.023.292-.023.642-.023 1.031v2.273c0 .39 0 .74.024 1.03.025.313.083.643.249.97a2.5 2.5 0 0 0 1.092 1.092c.325.164.656.223.968.247.292.024.642.024 1.03.024h4.273c.39 0 .74 0 1.03-.023.313-.025.644-.084.969-.248a2.5 2.5 0 0 0 1.092-1.094c.147-.303.232-.631.25-.968.023-.291.023-.642.023-1.03z" clip-rule="evenodd" stroke="currentColor"/><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 9.216V7a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h2.22" fill="none"/>
    </svg>
  );
});

export const PlayCircleFill = /*#__PURE__*/ forwardRef(function PlayCircleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-play-circle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M12 1.85C6.394 1.85 1.85 6.394 1.85 12S6.394 22.15 12 22.15 22.15 17.606 22.15 12 17.606 1.85 12 1.85Zm1.322 7.81c-.593-.381-1.052-.677-1.426-.871-.374-.195-.7-.31-1.02-.287a1.75 1.75 0 0 0-1.277.697c-.192.257-.272.593-.31 1.013-.039.42-.039.966-.039 1.67v.236c0 .704 0 1.25.038 1.67.039.42.119.756.311 1.013.304.407.77.66 1.276.697.32.023.647-.092 1.021-.287s.833-.49 1.425-.87l.185-.12c.513-.329.913-.586 1.206-.814.295-.23.51-.453.626-.726a1.75 1.75 0 0 0 0-1.362c-.115-.273-.331-.496-.626-.726-.293-.228-.693-.485-1.206-.815z" clip-rule="evenodd"/>
    </svg>
  );
});

export const PlayFill = /*#__PURE__*/ forwardRef(function PlayFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-play-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M15.357 5.47c-1.568-1.009-2.804-1.803-3.814-2.329s-1.95-.87-2.9-.801a5 5 0 0 0-3.646 1.99c-.57.762-.789 1.737-.893 2.873C4 8.336 4 9.806 4 11.669v.662c0 1.864 0 3.333.104 4.467.104 1.135.323 2.11.893 2.872a5 5 0 0 0 3.647 1.99c.949.069 1.888-.274 2.9-.8 1.009-.526 2.245-1.32 3.813-2.329l.52-.334c1.356-.872 2.433-1.564 3.226-2.183.802-.625 1.432-1.262 1.772-2.068a5 5 0 0 0 0-3.892c-.34-.806-.97-1.443-1.772-2.068-.793-.618-1.87-1.31-3.227-2.183z"/>
    </svg>
  );
});

export const Plug = /*#__PURE__*/ forwardRef(function Plug({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-plug', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M6.568 3c-.252 0-.498 0-.706.017a2 2 0 0 0-.77.201 2 2 0 0 0-.874.874 2 2 0 0 0-.201.77C4 5.07 4 5.316 4 5.568v1.61q-.183.059-.362.149a3 3 0 0 0-1.311 1.311c-.193.378-.264.772-.296 1.167C2 10.18 2 10.635 2 11.161v2.482c0 1.084 0 1.958.058 2.666.06.729.185 1.369.487 1.961a5 5 0 0 0 2.185 2.185c.592.302 1.233.428 1.961.487C7.4 21 8.273 21 9.357 21h5.286c1.084 0 1.958 0 2.666-.058.729-.06 1.369-.185 1.961-.487a5 5 0 0 0 2.185-2.185c.302-.592.428-1.232.487-1.961C22 15.6 22 14.727 22 13.643V11.16c0-.527 0-.981-.03-1.356-.033-.395-.104-.789-.297-1.167a3 3 0 0 0-1.311-1.311q-.18-.09-.362-.149v-1.61c0-.252 0-.498-.017-.706a2 2 0 0 0-.201-.77 2 2 0 0 0-.874-.874 2 2 0 0 0-.77-.201C17.93 3 17.684 3 17.432 3h-1.864c-.252 0-.498 0-.706.017a2 2 0 0 0-.77.201 2 2 0 0 0-.874.874 2 2 0 0 0-.201.77C13 5.07 13 5.316 13 5.568V7h-2V5.568c0-.252 0-.498-.017-.706a2 2 0 0 0-.201-.77 2 2 0 0 0-.874-.874 2 2 0 0 0-.77-.201C8.93 3 8.684 3 8.432 3z"/>
    </svg>
  );
});

export const PlusSquare = /*#__PURE__*/ forwardRef(function PlusSquare({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-plus-square', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M11.963 2h.074c1.366 0 2.443 0 3.314.06.888.06 1.634.186 2.328.473a7 7 0 0 1 3.788 3.788c.287.694.413 1.44.474 2.328.059.87.059 1.948.059 3.314v.074c0 1.366 0 2.443-.06 3.314-.06.888-.186 1.634-.473 2.328a7 7 0 0 1-3.788 3.788c-.694.287-1.44.413-2.328.474-.87.059-1.948.059-3.314.059h-.074c-1.366 0-2.443 0-3.314-.06-.888-.06-1.634-.186-2.328-.473a7 7 0 0 1-3.788-3.788c-.287-.694-.413-1.44-.474-2.328C2 14.481 2 13.403 2 12.037v-.074c0-1.366 0-2.443.06-3.314.06-.888.186-1.634.473-2.328A7 7 0 0 1 6.32 2.533c.694-.287 1.44-.413 2.328-.474C9.519 2 10.597 2 11.963 2ZM13 8.9a1 1 0 1 0-2 0V11H8.9a1 1 0 1 0 0 2H11v2.1a1 1 0 1 0 2 0V13h2.1a1 1 0 1 0 0-2H13z" clip-rule="evenodd"/>
    </svg>
  );
});

export const QuestionCircleFill = /*#__PURE__*/ forwardRef(function QuestionCircleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-question-circle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10S2 17.523 2 12Zm8.282-2.281a1.719 1.719 0 1 1 2.652 1.443c-.4.26-.863.606-1.233 1.049C11.327 12.658 11 13.259 11 14a1 1 0 1 0 2 0c0-.123.05-.286.234-.505.188-.225.465-.446.789-.656a3.719 3.719 0 1 0-5.741-3.12 1 1 0 0 0 2 0ZM12 16a1 1 0 1 0 0 2h.001a1 1 0 1 0 0-2z"/>
    </svg>
  );
});

export const Quote = /*#__PURE__*/ forwardRef(function Quote({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-quote', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M18.575 7.118a8.45 8.45 0 0 0-2.64 3.023Q16.445 10 17 9.998a4 4 0 1 1-4 4c0-3.522 1.75-6.635 4.424-8.516a1 1 0 1 1 1.151 1.636Zm-10 0a8.45 8.45 0 0 0-2.64 3.023Q6.445 10 7 9.998a4 4 0 1 1-4 4c0-3.522 1.75-6.635 4.425-8.516a1 1 0 1 1 1.15 1.636Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Robot = /*#__PURE__*/ forwardRef(function Robot({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-robot', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M13 2a1 1 0 1 0-2 0v4H9.8c-1.668 0-2.748 0-3.654.294a6 6 0 0 0-3.852 3.852C1.999 11.052 2 12.13 2 13.8v.4c0 1.669 0 2.748.294 3.654a6 6 0 0 0 3.852 3.852c.906.295 1.985.294 3.654.294h4.4c1.669 0 2.748 0 3.654-.294a6 6 0 0 0 3.852-3.852c.295-.906.294-1.985.294-3.654v-.4c0-1.669 0-2.748-.294-3.654a6 6 0 0 0-3.852-3.852C16.948 5.999 15.87 6 14.2 6H13zM6.9 13a2.1 2.1 0 1 1 4.2 0 2.1 2.1 0 0 1-4.2 0Zm6 0a2.1 2.1 0 1 1 4.2 0 2.1 2.1 0 0 1-4.2 0Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Search = /*#__PURE__*/ forwardRef(function Search({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-search', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M10 2a8 8 0 1 0 4.906 14.32l5.387 5.387a1 1 0 0 0 1.414-1.414l-5.387-5.387A8 8 0 0 0 10 2Z"/>
    </svg>
  );
});

// Bigger-headed magnifier for the canvas control cluster, where the icon sits
// beside the gear and grid at 16px and needs more visual weight. Same solid
// dooicons construction as `Search`, just a larger lens (r 9.5 vs 8).
export const SearchBig = /*#__PURE__*/ forwardRef(function SearchBig({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-search-big', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M11.5 2a9.5 9.5 0 1 0 5.973 16.888l2.82 2.82a1 1 0 0 0 1.414-1.415l-2.82-2.82A9.5 9.5 0 0 0 11.5 2Z"/>
    </svg>
  );
});

export const ShieldCheck = /*#__PURE__*/ forwardRef(function ShieldCheck({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-shield-check', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M10.543 1.427a4 4 0 0 1 2.717 0l5.466 1.974a4 4 0 0 1 2.63 3.455l.226 2.951a12 12 0 0 1-6.25 11.472l-1.488.806a4 4 0 0 1-3.886-.042l-1.52-.867A12 12 0 0 1 2.39 10.29l.127-3.309a4 4 0 0 1 2.638-3.608zm5.253 9.133a1 1 0 0 0-1.128-1.652 14.4 14.4 0 0 0-3.67 3.6L9.84 11.35a1 1 0 1 0-1.413 1.415l2.04 2.038a1 1 0 0 0 1.575-.211 12.3 12.3 0 0 1 3.755-4.032Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const ShieldFill = /*#__PURE__*/ forwardRef(function ShieldFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-shield-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M13.26 1.427a4 4 0 0 0-2.717 0L5.155 3.373a4 4 0 0 0-2.638 3.608l-.127 3.31a12 12 0 0 0 6.047 10.885l1.52.867a4 4 0 0 0 3.887.042l1.489-.806a12 12 0 0 0 6.25-11.472l-.228-2.95a4 4 0 0 0-2.63-3.456z"/>
    </svg>
  );
});

export const ShieldFillCheck = /*#__PURE__*/ forwardRef(function ShieldFillCheck({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-shield-fill-check', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M10.543 1.427a4 4 0 0 1 2.717 0l5.466 1.974a4 4 0 0 1 2.63 3.455l.226 2.951a12 12 0 0 1-6.25 11.472l-1.488.806a4 4 0 0 1-3.886-.042l-1.52-.867A12 12 0 0 1 2.39 10.29l.127-3.309a4 4 0 0 1 2.638-3.608zm5.253 9.133a1 1 0 0 0-1.128-1.652 14.4 14.4 0 0 0-3.67 3.6L9.84 11.35a1 1 0 1 0-1.413 1.415l2.04 2.038a1 1 0 0 0 1.575-.211 12.3 12.3 0 0 1 3.755-4.032Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const ShieldSlashFill = /*#__PURE__*/ forwardRef(function ShieldSlashFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-shield-slash-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M22.707 2.707a1 1 0 0 0-1.414-1.414L19.05 3.535a4 4 0 0 0-.325-.134L13.26 1.427a4 4 0 0 0-2.717 0L5.156 3.373A4 4 0 0 0 2.518 6.98l-.128 3.31a12 12 0 0 0 2.329 7.577l-3.426 3.426a1 1 0 1 0 1.414 1.414z"/><path d="M21.525 9.06a1 1 0 0 0-1.704-.631L8.496 19.754a1 1 0 0 0 .212 1.576l1.25.713a4 4 0 0 0 3.887.042l1.488-.806a12 12 0 0 0 6.25-11.472z"/>
    </svg>
  );
});

export const StarFill = /*#__PURE__*/ forwardRef(function StarFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-star-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M13.542 2.416a3.06 3.06 0 0 0-3.084 0c-.512.299-.862.795-1.158 1.304-.3.517-.63 1.208-1.034 2.056l-.02.04c-.273.574-.337.689-.408.772a1.1 1.1 0 0 1-.397.289c-.102.042-.231.067-.86.15l-.045.006c-.931.123-1.691.223-2.275.349-.575.123-1.156.303-1.598.698a3.06 3.06 0 0 0-.953 2.933c.126.579.49 1.066.882 1.504.399.444.955.972 1.636 1.619l.033.03c.46.438.55.534.607.628.086.142.138.302.152.467.009.11-.007.24-.123.865l-.008.044c-.171.923-.31 1.677-.372 2.27-.06.586-.068 1.194.17 1.736a3.06 3.06 0 0 0 2.495 1.813c.59.06 1.166-.136 1.704-.374.546-.242 1.22-.607 2.045-1.055l.04-.022c.557-.303.677-.358.784-.384a1.06 1.06 0 0 1 .49 0c.107.026.227.081.785.384l.04.021c.825.449 1.499.814 2.044 1.056.539.238 1.114.434 1.704.374a3.06 3.06 0 0 0 2.495-1.812c.239-.543.23-1.15.17-1.736-.061-.594-.2-1.347-.372-2.271l-.008-.044c-.116-.625-.131-.755-.122-.865.013-.165.065-.325.151-.467.057-.094.147-.19.608-.627l.032-.03c.681-.648 1.237-1.176 1.636-1.62.393-.438.757-.925.882-1.504a3.06 3.06 0 0 0-.953-2.933c-.442-.395-1.023-.575-1.598-.698-.583-.126-1.343-.226-2.275-.349l-.044-.006c-.63-.083-.759-.108-.86-.15a1.06 1.06 0 0 1-.397-.289c-.072-.083-.136-.198-.41-.771l-.019-.04C15.33 4.927 15 4.236 14.7 3.72c-.295-.509-.646-1.005-1.158-1.304Z"/>
    </svg>
  );
});

export const StickyFill = /*#__PURE__*/ forwardRef(function StickyFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-sticky-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M7.759 3h8.481c.805 0 1.47 0 2.01.044.563.046 1.08.145 1.565.392a4 4 0 0 1 1.748 1.748c.247.485.346 1.002.392 1.564C22 7.29 22 7.954 22 8.758v6.484c0 .805 0 1.47-.044 2.01-.046.563-.145 1.08-.392 1.565a4 4 0 0 1-1.748 1.748c-.485.247-1.002.346-1.564.392-.541.044-1.206.044-2.01.044H7.758c-.805 0-1.47 0-2.01-.044-.563-.046-1.08-.145-1.565-.392a4 4 0 0 1-1.748-1.748c-.247-.485-.346-1.002-.392-1.564C2 16.71 2 16.046 2 15.242V8.758c0-.805 0-1.47.044-2.01.046-.563.145-1.08.392-1.565a4 4 0 0 1 1.748-1.748c.485-.247 1.002-.346 1.564-.392C6.29 3 6.955 3 7.759 3ZM4 9v6.2c0 .857 0 1.439.038 1.889.035.438.1.663.18.819a2 2 0 0 0 .874.874c.156.08.38.145.819.18C6.361 19 6.943 19 7.8 19h8.4c.857 0 1.439 0 1.889-.038.438-.035.663-.1.819-.18a2 2 0 0 0 .874-.874c.08-.156.145-.38.18-.819.037-.45.038-1.032.038-1.889V9zm2 3a1 1 0 0 1 1-1h10a1 1 0 0 1 0 2H7a1 1 0 0 1-1-1Zm1 3a1 1 0 0 0 0 2h7a1 1 0 0 0 0-2z" clip-rule="evenodd"/>
    </svg>
  );
});

export const StopwatchFill = /*#__PURE__*/ forwardRef(function StopwatchFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-stopwatch-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M10 1a1 1 0 0 0 0 2h1v2.055A9.001 9.001 0 0 0 12 23a9 9 0 0 0 1-17.945V3h1a1 1 0 1 0 0-2zm5.359 10.806a1 1 0 0 0-1.414-1.415l-2.829 2.829a1 1 0 0 0 1.414 1.414z" clip-rule="evenodd"/><path d="M18.66 4.615a1 1 0 0 1 1.413 0l1.061 1.06A1 1 0 0 1 19.72 7.09l-1.06-1.061a1 1 0 0 1 0-1.414Z"/>
    </svg>
  );
});

export const SunFill = /*#__PURE__*/ forwardRef(function SunFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-sun-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <g clip-path="url(#icon-x36qq4km5-a)"><path d="M12 0c.5523 0 1 .4477 1 1v1c0 .5523-.4477 1-1 1s-1-.4477-1-1V1c0-.5523.4477-1 1-1Z"/><path d="M3.5147 3.5147c.3905-.3905 1.0237-.3905 1.4142 0l.7071.7071c.3906.3906.3906 1.0237 0 1.4142-.3905.3906-1.0236.3906-1.4142 0l-.707-.707c-.3906-.3906-.3906-1.0238 0-1.4143Z"/><path d="M20.4853 3.5147c.3905.3905.3905 1.0237 0 1.4142l-.7071.7071c-.3906.3906-1.0237.3906-1.4142 0-.3906-.3905-.3906-1.0236 0-1.4142l.7071-.707c.3905-.3906 1.0237-.3906 1.4142 0Z"/><path d="M0 12c0-.5523.4477-1 1-1h1c.5523 0 1 .4477 1 1s-.4477 1-1 1H1c-.5523 0-1-.4477-1-1Z"/><path d="M21 12c0-.5523.4477-1 1-1h1c.5523 0 1 .4477 1 1s-.4477 1-1 1h-1c-.5523 0-1-.4477-1-1Z"/><path d="M5.636 18.364c.3906.3905.3906 1.0236 0 1.4142l-.707.7071c-.3906.3905-1.0238.3905-1.4143 0s-.3905-1.0237 0-1.4142l.7071-.7071c.3906-.3906 1.0237-.3906 1.4142 0Z"/><path d="M18.364 18.364c.3905-.3906 1.0236-.3906 1.4142 0l.7071.7071c.3905.3905.3905 1.0237 0 1.4142s-1.0237.3905-1.4142 0l-.7071-.7071c-.3906-.3906-.3906-1.0237 0-1.4142Z"/><path d="M12 21c.5523 0 1 .4477 1 1v1c0 .5523-.4477 1-1 1s-1-.4477-1-1v-1c0-.5523.4477-1 1-1Z"/><path d="M5 12c0-3.866 3.134-7 7-7s7 3.134 7 7-3.134 7-7 7-7-3.134-7-7Z"/></g><defs><clipPath id="icon-x36qq4km5-a"><path d="M0 0h24v24H0z"/></clipPath></defs>
    </svg>
  );
});

export const SunriseFill = /*#__PURE__*/ forwardRef(function SunriseFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-sunrise-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12 12a6 6 0 0 1 5.658 7.997l3.343.003a1 1 0 0 1-.002 2l-18-.016-.103-.005a1 1 0 0 1 .105-1.995l3.337.002A6 6 0 0 1 12 12Z"/><path d="M3 16a1 1 0 1 1 0 2H2a1 1 0 1 1 0-2z"/><path d="M22.103 16.005a1 1 0 0 1 0 1.99L22 18h-1a1 1 0 1 1 0-2h1z"/><path d="M3.72 9.765a1 1 0 0 1 1.41-.096l.754.658.073.071a1 1 0 0 1-1.31 1.499l-.08-.064-.753-.658a1 1 0 0 1-.094-1.41Z"/><path d="M18.876 9.669a1 1 0 0 1 1.316 1.506l-.753.658a1 1 0 0 1-1.316-1.506z"/><path d="M12.132 2.006c.262.022.52.11.748.264l.111.082.312.26q.926.8 1.691 1.756l.25.321.057.085a1 1 0 0 1-1.592 1.195l-.065-.08-.212-.273A11 11 0 0 0 13 5.108V9a1 1 0 1 1-2 0V5.108q-.339.375-.644.782l-.065.079a1 1 0 0 1-1.534-1.28l.249-.32a13.2 13.2 0 0 1 2.003-2.017l.111-.082c.265-.18.573-.27.88-.27z"/>
    </svg>
  );
});

export const SunsetFill = /*#__PURE__*/ forwardRef(function SunsetFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-sunset-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12 12a6 6 0 0 1 5.658 7.997l3.343.003a1 1 0 0 1-.002 2l-18-.016-.103-.005a1 1 0 0 1 .105-1.995l3.337.002A6 6 0 0 1 12 12Z"/><path d="M3 16a1 1 0 1 1 0 2H2a1 1 0 1 1 0-2z"/><path d="M22.103 16.005a1 1 0 0 1 0 1.99L22 18h-1a1 1 0 1 1 0-2h1z"/><path d="M3.72 9.765a1 1 0 0 1 1.41-.096l.754.658.073.071a1 1 0 0 1-1.31 1.499l-.08-.064-.753-.658a1 1 0 0 1-.094-1.41Z"/><path d="M18.876 9.669a1 1 0 0 1 1.316 1.506l-.753.658a1 1 0 0 1-1.316-1.506z"/><path d="M12.132 9.994c.262-.022.52-.11.748-.264l.111-.082.312-.26a13 13 0 0 0 1.691-1.756l.25-.321.057-.085a1 1 0 0 0-1.592-1.195l-.065.08-.212.273a11 11 0 0 1-.432.508V3a1 1 0 1 0-2 0v3.892q-.339-.375-.644-.782l-.065-.079a1 1 0 0 0-1.534 1.28l.249.32a13.2 13.2 0 0 0 2.003 2.017l.111.082c.265.18.573.27.88.27z"/>
    </svg>
  );
});

export const TerminalFill = /*#__PURE__*/ forwardRef(function TerminalFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-terminal-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M13.044 2h-2.088c-1.363 0-2.447 0-3.321.071-.896.074-1.66.227-2.359.583a6 6 0 0 0-2.622 2.622c-.356.7-.51 1.463-.583 2.359C2 8.509 2 9.593 2 10.956v2.088c0 1.363 0 2.447.071 3.321.074.896.227 1.66.583 2.359a6 6 0 0 0 2.622 2.622c.7.356 1.463.51 2.359.583.874.071 1.958.071 3.321.071h2.088c1.363 0 2.447 0 3.321-.071.896-.074 1.66-.227 2.359-.583a6 6 0 0 0 2.622-2.622c.356-.7.51-1.463.583-2.359.071-.874.071-1.958.071-3.321v-2.088c0-1.363 0-2.447-.071-3.321-.074-.896-.227-1.66-.583-2.359a6 6 0 0 0-2.622-2.622c-.7-.356-1.463-.51-2.359-.583C15.491 2 14.407 2 13.044 2ZM7.707 7.293a1 1 0 0 0-1.414 1.414L7.586 10l-1.293 1.293a1 1 0 1 0 1.414 1.414l2-2a1 1 0 0 0 0-1.414zM12 11a1 1 0 1 0 0 2h3a1 1 0 1 0 0-2z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Trash = /*#__PURE__*/ forwardRef(function Trash({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-trash', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M12 1a4.24 4.24 0 0 0-3.789 2.342L7.382 5H4a1 1 0 0 0 0 2h1v8.036c0 .901 0 1.629.04 2.22.042.61.13 1.148.34 1.657a5 5 0 0 0 2.707 2.706c.51.212 1.048.3 1.656.34.592.041 1.32.041 2.221.041h.072c.901 0 1.629 0 2.22-.04.61-.042 1.148-.13 1.657-.34a5 5 0 0 0 2.706-2.707c.212-.51.3-1.048.34-1.656.041-.592.041-1.32.041-2.222V7h1a1 1 0 1 0 0-2h-3.382l-.83-1.658A4.24 4.24 0 0 0 12 1Zm-2 3.236L9.618 5h4.764L14 4.236a2.236 2.236 0 0 0-4 0Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Trash3Fill = /*#__PURE__*/ forwardRef(function Trash3Fill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-trash3-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M12 1a4.24 4.24 0 0 0-3.789 2.342L7.382 5H4a1 1 0 0 0 0 2h1v8.036c0 .901 0 1.629.04 2.22.042.61.13 1.148.34 1.657a5 5 0 0 0 2.707 2.706c.51.212 1.048.3 1.656.34.592.041 1.32.041 2.221.041h.072c.901 0 1.629 0 2.22-.04.61-.042 1.148-.13 1.657-.34a5 5 0 0 0 2.706-2.707c.212-.51.3-1.048.34-1.656.041-.592.041-1.32.041-2.222V7h1a1 1 0 1 0 0-2h-3.382l-.83-1.658A4.24 4.24 0 0 0 12 1Zm-2 3.236L9.618 5h4.764L14 4.236a2.236 2.236 0 0 0-4 0Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Upload = /*#__PURE__*/ forwardRef(function Upload({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-upload', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12 3c-.38 0-.76.127-1.073.38A16 16 0 0 0 8.2 6.212a1 1 0 0 0 .9 1.595q.46-.048.884-.099c.35-.04.686-.08 1.016-.11V15a1 1 0 1 0 2 0V7.599q.493.045 1.015.11.424.05.885.098a1 1 0 0 0 .9-1.595 16 16 0 0 0-2.727-2.832A1.7 1.7 0 0 0 12 3Z"/><path d="M4 15a1 1 0 1 0-2 0 6 6 0 0 0 6 6h8a6 6 0 0 0 6-6 1 1 0 1 0-2 0 4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/>
    </svg>
  );
});

export const WalletFill = /*#__PURE__*/ forwardRef(function WalletFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-wallet-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M18.994 6.344c-.017-.728-.075-1.336-.298-1.875a4 4 0 0 0-2.165-2.165c-.418-.173-.852-.241-1.321-.273C14.757 2 14.204 2 13.534 2H9.956c-1.363 0-2.447 0-3.321.071-.896.074-1.66.227-2.359.583a6 6 0 0 0-2.622 2.622c-.356.7-.51 1.463-.582 2.359C1 8.509 1 9.593 1 10.956v3.666c0 1.23-.001 2.569.457 3.674a6 6 0 0 0 3.247 3.247c.602.25 1.244.356 1.992.407.732.05 1.634.05 2.768.05h5.072c1.135 0 2.037 0 2.768-.05.748-.05 1.39-.157 1.992-.407a6 6 0 0 0 3.247-3.247c.458-1.105.458-2.444.457-3.674v-.158c0-1.134 0-2.036-.05-2.768-.05-.748-.157-1.39-.407-1.992a6 6 0 0 0-3.247-3.247q-.15-.062-.302-.113Zm-3.92-2.318c.367.025.558.07.691.126a2 2 0 0 1 1.083 1.083c.07.169.11.382.132.797A53 53 0 0 0 14.6 6H9.465c-1.134 0-2.036 0-2.768.05-.748.05-1.39.158-1.992.407a6 6 0 0 0-1.603.983c.068-.567.177-.947.335-1.256a4 4 0 0 1 1.748-1.748c.37-.189.842-.308 1.614-.371C7.58 4 8.583 4 10 4h3.5c.713 0 1.197 0 1.573.026ZM14 11h3a1 1 0 1 1 0 2h-3a1 1 0 1 1 0-2Z"/>
    </svg>
  );
});

export const Window = /*#__PURE__*/ forwardRef(function Window({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-window', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M22 9.27v-.04c0-.805 0-1.47-.044-2.01-.046-.563-.145-1.08-.392-1.565a4 4 0 0 0-1.748-1.748c-.485-.247-1.002-.346-1.564-.392-.541-.044-1.206-.044-2.01-.044H7.758c-.805 0-1.47 0-2.01.044-.563.046-1.08.145-1.565.392a4 4 0 0 0-1.748 1.748c-.247.485-.346 1.002-.392 1.564C2 7.759 2 8.425 2 9.229v.043c0 .11.09.2.2.2h19.6a.2.2 0 0 0 .2-.2zm-20 6.4v-3.4c0-.28 0-.42.054-.526a.5.5 0 0 1 .219-.218c.107-.055.247-.055.527-.055h18.4c.28 0 .42 0 .527.055a.5.5 0 0 1 .218.218c.055.107.055.247.055.527v3.44c0 .806 0 1.47-.044 2.01-.046.564-.145 1.08-.392 1.566a4 4 0 0 1-1.748 1.748c-.485.247-1.002.346-1.564.392-.541.044-1.206.044-2.01.044H7.758c-.805 0-1.47 0-2.01-.044-.563-.046-1.08-.145-1.565-.392a4 4 0 0 1-1.748-1.748c-.247-.485-.346-1.002-.392-1.564C2 17.182 2 16.517 2 15.713zm4-10.3a1.1 1.1 0 0 0 0 2.2h.01a1.1 1.1 0 1 0 0-2.2zm1.9 1.1A1.1 1.1 0 0 1 9 5.37h.01a1.1 1.1 0 0 1 0 2.2H9a1.1 1.1 0 0 1-1.1-1.1Zm4.1-1.1a1.1 1.1 0 0 0 0 2.2h.01a1.1 1.1 0 0 0 0-2.2z" clip-rule="evenodd"/>
    </svg>
  );
});

export const XCircleFill = /*#__PURE__*/ forwardRef(function XCircleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-x-circle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M1.85 12C1.85 6.394 6.394 1.85 12 1.85c5.605 0 10.15 4.544 10.15 10.15 0 5.605-4.545 10.15-10.15 10.15S1.85 17.606 1.85 12Zm7.757-3.807a1 1 0 1 0-1.414 1.414L10.585 12l-2.392 2.393a1 1 0 1 0 1.414 1.414L12 13.414l2.393 2.393a1 1 0 0 0 1.414-1.414L13.414 12l2.393-2.393a1 1 0 0 0-1.414-1.414L12 10.586z" clip-rule="evenodd"/>
    </svg>
  );
});

export const Broadcast = /*#__PURE__*/ forwardRef(function Broadcast({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} className={['bi', 'bi-broadcast', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4a16 16 0 0 1 16 16M4 11.579A8.42 8.42 0 0 1 12.421 20m-8.011-.421h.011" fill="none"/>
    </svg>
  );
});

export const Check2 = /*#__PURE__*/ forwardRef(function Check2({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-check2', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M1.85 12C1.85 6.394 6.394 1.85 12 1.85S22.15 6.394 22.15 12 17.606 22.15 12 22.15 1.85 17.606 1.85 12Zm14.214-1.328a1 1 0 1 0-1.128-1.652l-.101.07a16 16 0 0 0-4.174 4.168l-1.454-1.453a1 1 0 0 0-1.414 1.415l2.341 2.339a1 1 0 0 0 1.575-.211 14 14 0 0 1 4.254-4.607z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CheckLg = /*#__PURE__*/ forwardRef(function CheckLg({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-check-lg', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M4.5 12.5 9.5 17.5 19.5 6.5a1.4 1.4 0 1 1 2 2L10.5 20.5a1.4 1.4 0 0 1-2 0L2.5 14.5a1.4 1.4 0 1 1 2-2Z"/>
    </svg>
  );
});

export const CircleFill = /*#__PURE__*/ forwardRef(function CircleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-circle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <circle cx="12" cy="12" r="9.5"/>
    </svg>
  );
});

export const ClockHistory = /*#__PURE__*/ forwardRef(function ClockHistory({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-clock-history', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M10 1a1 1 0 0 0 0 2h1v2.055A9.001 9.001 0 0 0 12 23a9 9 0 0 0 1-17.945V3h1a1 1 0 1 0 0-2zm5.359 10.806a1 1 0 0 0-1.414-1.415l-2.829 2.829a1 1 0 0 0 1.414 1.414z" clip-rule="evenodd"/><path d="M18.66 4.615a1 1 0 0 1 1.413 0l1.061 1.06A1 1 0 0 1 19.72 7.09l-1.06-1.061a1 1 0 0 1 0-1.414Z"/>
    </svg>
  );
});

export const CodeSlash = /*#__PURE__*/ forwardRef(function CodeSlash({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} className={['bi', 'bi-code-slash', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 18a28.2 28.2 0 0 0 4.848-5.49.93.93 0 0 0 0-1.02A28.2 28.2 0 0 0 17 6M7.004 18a28.2 28.2 0 0 1-4.848-5.49.93.93 0 0 1 0-1.02A28.2 28.2 0 0 1 7.004 6m7-1.999-4 16" fill="none"/>
    </svg>
  );
});

export const Command = /*#__PURE__*/ forwardRef(function Command({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} className={['bi', 'bi-command', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.333 14.667H6.667a2.667 2.667 0 1 0 2.666 2.666zm0 0h5.334m-5.334 0V9.333m5.334 5.334h2.666a2.667 2.667 0 1 1-2.666 2.666zm0 0V9.333m0 0V6.667a2.667 2.667 0 1 1 2.666 2.666zm0 0H9.333m0 0H6.667a2.667 2.667 0 1 1 2.666-2.666z" fill="none"/>
    </svg>
  );
});

export const DashLg = /*#__PURE__*/ forwardRef(function DashLg({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} className={['bi', 'bi-dash-lg', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h14" fill="none"/>
    </svg>
  );
});

export const GripVertical = /*#__PURE__*/ forwardRef(function GripVertical({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} className={['bi', 'bi-grip-vertical', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7.5 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" fill="none"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7.5 13a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" fill="none"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7.5 20a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" fill="none"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16.5 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" fill="none"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16.5 13a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" fill="none"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16.5 20a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" fill="none"/>
    </svg>
  );
});

export const Link45deg = /*#__PURE__*/ forwardRef(function Link45deg({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} className={['bi', 'bi-link-45deg', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12H9m6-5h1a5 5 0 0 1 0 10h-1M9 7H8a5 5 0 0 0 0 10h1" fill="none"/>
    </svg>
  );
});

export const List = /*#__PURE__*/ forwardRef(function List({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-list', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <rect x="4" y="4.5" width="16" height="3" rx="1.5"/><rect x="4" y="10.5" width="16" height="3" rx="1.5"/><rect x="4" y="16.5" width="16" height="3" rx="1.5"/>
    </svg>
  );
});

export const ListCheck = /*#__PURE__*/ forwardRef(function ListCheck({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} className={['bi', 'bi-list-check', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 12h6m-6 6h6M4 6h16m-6.5 8.978 2.341 2.339a15 15 0 0 1 4.558-4.936" fill="none"/>
    </svg>
  );
});

export const ListNested = /*#__PURE__*/ forwardRef(function ListNested({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} className={['bi', 'bi-list-nested', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 6H9m12 6H9m12 6H9M4 7a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm0 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm0 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" fill="none"/>
    </svg>
  );
});

export const ListUl = /*#__PURE__*/ forwardRef(function ListUl({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-list-ul', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <circle cx="5" cy="6" r="1.6"/><circle cx="5" cy="12" r="1.6"/><circle cx="5" cy="18" r="1.6"/><rect x="9" y="4.5" width="11" height="3" rx="1.5"/><rect x="9" y="10.5" width="11" height="3" rx="1.5"/><rect x="9" y="16.5" width="11" height="3" rx="1.5"/>
    </svg>
  );
});

export const PauseFill = /*#__PURE__*/ forwardRef(function PauseFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-pause-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <rect x="5.5" y="4" width="4.5" height="16" rx="2"/><rect x="14" y="4" width="4.5" height="16" rx="2"/>
    </svg>
  );
});

export const Plus = /*#__PURE__*/ forwardRef(function Plus({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-plus', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12 4a1.75 1.75 0 0 1 1.75 1.75v4.5h4.5a1.75 1.75 0 0 1 0 3.5h-4.5v4.5a1.75 1.75 0 0 1-3.5 0v-4.5h-4.5a1.75 1.75 0 0 1 0-3.5h4.5V5.75A1.75 1.75 0 0 1 12 4Z"/>
    </svg>
  );
});

export const PlusLg = /*#__PURE__*/ forwardRef(function PlusLg({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-plus-lg', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12 3a1.9 1.9 0 0 1 1.9 1.9v5.2h5.2a1.9 1.9 0 0 1 0 3.8h-5.2v5.2a1.9 1.9 0 0 1-3.8 0v-5.2H4.9a1.9 1.9 0 0 1 0-3.8h5.2V4.9A1.9 1.9 0 0 1 12 3Z"/>
    </svg>
  );
});

export const Rss = /*#__PURE__*/ forwardRef(function Rss({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-rss', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" clip-rule="evenodd" d="M10.956 2h2.088c1.363 0 2.447 0 3.321.071.896.074 1.66.227 2.359.583a6 6 0 0 1 2.622 2.622c.356.7.51 1.463.583 2.359.071.874.071 1.958.071 3.321v2.088c0 1.363 0 2.447-.071 3.321-.074.896-.227 1.66-.583 2.359a6 6 0 0 1-2.622 2.622c-.7.356-1.463.51-2.359.583-.874.071-1.958.071-3.321.071h-2.088c-1.363 0-2.447 0-3.321-.071-.896-.074-1.66-.227-2.359-.583a6 6 0 0 1-2.622-2.622c-.356-.7-.51-1.463-.583-2.359C2 15.491 2 14.407 2 13.044v-2.088c0-1.363 0-2.447.071-3.321.074-.896.227-1.66.583-2.359a6 6 0 0 1 2.622-2.622c.7-.356 1.463-.51 2.359-.583C8.509 2 9.593 2 10.956 2ZM7 6a1 1 0 0 0 0 2 9 9 0 0 1 9 9 1 1 0 1 0 2 0A11 11 0 0 0 7 6Zm0 4.737a1 1 0 0 0 0 2A4.26 4.26 0 0 1 11.263 17a1 1 0 1 0 2 0A6.26 6.26 0 0 0 7 10.737Zm.256 5a1 1 0 0 0 0 2h.007a1 1 0 1 0 0-2z"/>
    </svg>
  );
});

export const TextLeft = /*#__PURE__*/ forwardRef(function TextLeft({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-text-left', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M13 3.241v-2.24L12.463 1h-2.106C9.273 1 8.4 1 7.691 1.058c-.728.06-1.369.185-1.96.487A5 5 0 0 0 3.544 3.73c-.302.592-.428 1.233-.487 1.961C3 6.4 3 7.273 3 8.357v7.286c0 1.084 0 1.958.058 2.666.06.729.185 1.369.487 1.961a5 5 0 0 0 2.185 2.185c.592.302 1.233.428 1.961.487C8.4 23 9.273 23 10.357 23h3.286c1.084 0 1.958 0 2.666-.058.729-.06 1.369-.185 1.961-.487a5 5 0 0 0 2.185-2.185c.302-.592.428-1.232.487-1.961C21 17.6 21 16.727 21 15.643V9.537L20.999 9h-2.24c-.805 0-1.47 0-2.01-.044-.563-.046-1.08-.145-1.565-.392a4 4 0 0 1-1.748-1.748c-.247-.485-.346-1.002-.392-1.564C13 4.71 13 4.046 13 3.242ZM8 12a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2zm0 4a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2z" clip-rule="evenodd"/><path d="M15 3.2V1.283q.501.176.956.454c.506.31.93.735 1.544 1.348L18.913 4.5c.615.614 1.04 1.04 1.35 1.545q.278.455.454.956H18.8c-.857 0-1.439 0-1.889-.037-.438-.036-.663-.101-.819-.18a2 2 0 0 1-.874-.875c-.08-.156-.145-.38-.18-.819C15 4.639 15 4.057 15 3.2Z"/>
    </svg>
  );
});

export const ThreeDots = /*#__PURE__*/ forwardRef(function ThreeDots({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-three-dots', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/>
    </svg>
  );
});

export const ThreeDotsVertical = /*#__PURE__*/ forwardRef(function ThreeDotsVertical({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-three-dots-vertical', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/>
    </svg>
  );
});

export const XLg = /*#__PURE__*/ forwardRef(function XLg({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-x-lg', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M5.4 4.1a1.4 1.4 0 0 0-2 2L10 12l-6.6 6.9a1.4 1.4 0 1 0 2 2L12 14l6.6 6.9a1.4 1.4 0 1 0 2-2L14 12l6.6-5.9a1.4 1.4 0 0 0-2-2L12 10 5.4 4.1Z"/>
    </svg>
  );
});

export const App = /*#__PURE__*/ forwardRef(function App({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-app', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M16.416 2c-.38 0-.708 0-1.001.058a3 3 0 0 0-2.357 2.357c-.059.293-.058.62-.058 1.001v.168c0 .38 0 .709.058 1.001a3 3 0 0 0 2.357 2.357c.293.059.62.058 1.001.058h2.168c.38 0 .709 0 1.001-.058a3 3 0 0 0 2.357-2.357c.059-.292.058-.62.058-1.001v-.168c0-.38 0-.708-.058-1.001a3 3 0 0 0-2.357-2.357c-.293-.059-.62-.058-1.001-.058z"/><path d="M6.162 2c-.528 0-.982 0-1.357.03-.395.033-.788.104-1.167.297a3 3 0 0 0-1.31 1.311c-.194.378-.265.772-.297 1.167C2 5.18 2 5.635 2 6.162v2.677c0 .527-.001.982.03 1.356.032.396.103.789.296 1.167a3 3 0 0 0 1.311 1.311c.378.193.772.264 1.167.297.375.03.83.03 1.356.03h.678c.527 0 .982 0 1.356-.03.395-.033.789-.104 1.167-.297a3 3 0 0 0 1.311-1.31c.193-.38.264-.772.297-1.168.03-.374.03-.83.03-1.356V6.162c0-.528 0-.982-.03-1.357-.033-.395-.104-.788-.297-1.167a3 3 0 0 0-1.31-1.31c-.38-.194-.773-.265-1.168-.297C7.821 2 7.365 2 6.84 2z"/><path d="M17.162 11c-.528 0-.982 0-1.357.03-.395.033-.788.104-1.167.297a3 3 0 0 0-1.31 1.311c-.194.379-.265.772-.297 1.167-.03.375-.03.83-.03 1.357v2.677c0 .527 0 .982.03 1.356.032.395.103.789.296 1.167a3 3 0 0 0 1.311 1.311c.379.193.772.264 1.167.297.375.03.83.03 1.357.03h.677c.527 0 .982 0 1.356-.03.395-.033.789-.104 1.167-.297a3 3 0 0 0 1.311-1.31c.193-.38.264-.773.297-1.168.03-.375.03-.83.03-1.356v-2.677c0-.528 0-.982-.03-1.357-.033-.395-.104-.788-.297-1.167a3 3 0 0 0-1.31-1.31c-.38-.194-.773-.265-1.168-.297-.375-.03-.83-.03-1.356-.03z"/><path d="M5.416 15c-.38 0-.708 0-1.001.058a3 3 0 0 0-2.357 2.357c-.059.293-.058.62-.058 1.001v.168c0 .38 0 .709.058 1.001a3 3 0 0 0 2.357 2.357c.293.059.62.058 1.001.058h2.168c.38 0 .709 0 1.001-.058a3 3 0 0 0 2.357-2.357c.059-.293.058-.62.058-1.001v-.168c0-.38 0-.708-.058-1.001a3 3 0 0 0-2.357-2.357c-.293-.059-.62-.058-1.001-.058z"/>
    </svg>
  );
});

export const BalloonFill = /*#__PURE__*/ forwardRef(function BalloonFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-balloon-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M10.243 1.37a1 1 0 1 0-1.552 1.26c1.04 1.28 1.377 3.004.86 4.554a1 1 0 0 0 1.898.632c.74-2.221.25-4.656-1.206-6.447Z"/><path d="M14 3a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2z"/><path d="M22.288 5.307a1 1 0 0 0-.575-1.916C18.18 4.452 15.003 6.331 12.7 9.4a1 1 0 0 0 1.6 1.2c1.99-2.653 4.764-4.325 7.988-5.293Z"/><path d="M6 4a1 1 0 0 0 0 2h.01a1 1 0 1 0 0-2z"/><path d="M12.628 11.372c-1.226-1.227-2.53-2.202-3.674-2.774-.566-.283-1.146-.494-1.688-.558-.528-.062-1.204-.002-1.709.503-.277.277-.42.61-.483.936-.139.194-.275.42-.404.65-.21.373-.44.83-.675 1.34a37 37 0 0 0-1.415 3.546c-.429 1.263-.793 2.578-.952 3.7-.08.559-.114 1.11-.064 1.604.048.47.188 1.035.595 1.46.416.434.987.587 1.458.642.493.058 1.047.027 1.607-.05 1.123-.153 2.446-.515 3.717-.944a37 37 0 0 0 3.574-1.417 20 20 0 0 0 1.35-.678c.232-.13.46-.267.656-.406a1.77 1.77 0 0 0 .936-.483c.505-.505.565-1.181.503-1.709-.064-.542-.275-1.122-.559-1.688-.571-1.144-1.546-2.448-2.773-3.674Zm-4.568-.985c.904.452 2.037 1.282 3.154 2.399s1.947 2.25 2.399 3.154c.225.45.33.793.36 1.019-.3-.038-.828-.22-1.555-.657C11.616 15.819 10.7 15.1 9.8 14.2s-1.619-1.816-2.102-2.618c-.438-.727-.619-1.255-.657-1.554.226.028.57.134 1.019.36Z"/><path d="M21 9a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2z"/><path d="M16 11a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2z"/><path d="M22.857 16.486c-1.382-2.304-3.812-2.788-5.998-2.476a1 1 0 0 0 .282 1.98c1.746-.25 3.191.174 4.001 1.525a1 1 0 1 0 1.715-1.03Z"/><path d="M18 18a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2z"/>
    </svg>
  );
});

export const Binoculars = /*#__PURE__*/ forwardRef(function Binoculars({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-binoculars', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M19.713 2.308a1 1 0 0 1 1.124.73l2.448 9.136a1 1 0 0 1-.707 1.225l-1.931.517a3 3 0 0 1-3.104-1.008l-2.573.512-.004.037a3 3 0 0 1-.808 1.623l2.737 5.473.04.093a1 1 0 0 1-1.779.89l-.05-.089-2.737-5.47a3 3 0 0 1-.74-.001l-2.734 5.471a1 1 0 0 1-1.79-.894l2.736-5.474q-.24-.25-.42-.552l-5.386 1.076a2 2 0 0 1-2.323-1.445l-.55-2.053a2 2 0 0 1 1.29-2.413l.853-.289-.173-.644a1 1 0 0 1 1.932-.518l.14.518L15.495 5.27a3 3 0 0 1 2.185-2.423l1.931-.518zm-16.62 9.279.55 2.054 5.388-1.075A3 3 0 0 1 12 10c1.093 0 2.047.587 2.571 1.461l2.194-.437-1-3.734z" clip-rule="evenodd"/>
    </svg>
  );
});

export const BookFill = /*#__PURE__*/ forwardRef(function BookFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-book-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M11 5.197c0-.892-.588-1.688-1.462-1.866-2.621-.535-5.579-.536-8.034.867A1 1 0 0 0 1 5.067v15.5a1 1 0 0 0 1.394.919c2.607-1.118 5.852-.48 8.606.669z"/><path d="M13 22.155c2.754-1.15 5.999-1.787 8.606-.67A1 1 0 0 0 23 20.568v-15.5a1 1 0 0 0-.504-.869c-2.455-1.403-5.413-1.402-8.034-.867C13.588 3.51 13 4.306 13 5.198z"/>
    </svg>
  );
});

export const BookmarkStarFill = /*#__PURE__*/ forwardRef(function BookmarkStarFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-bookmark-star-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path fill-rule="evenodd" d="M11.8 1h.4c1.669 0 2.748 0 3.654.294a6 6 0 0 1 3.852 3.852c.295.906.294 1.986.294 3.655V22a1 1 0 0 1-1.65.758l-1.794-1.537c-.936-.802-1.596-1.367-2.15-1.773-.543-.398-.926-.599-1.287-.704a4 4 0 0 0-2.238 0c-.361.105-.744.306-1.288.704-.553.406-1.213.971-2.148 1.773L5.65 22.759A1 1 0 0 1 4 22V8.8c0-1.669 0-2.748.294-3.654a6 6 0 0 1 3.852-3.852C9.052.999 10.132 1 11.8 1Zm3.764 7.826a1 1 0 0 0-1.128-1.652 14 14 0 0 0-3.575 3.53L9.707 9.551a1 1 0 0 0-1.414 1.415L10.33 13a1 1 0 0 0 1.574-.21 12 12 0 0 1 3.66-3.964Z" clip-rule="evenodd"/>
    </svg>
  );
});

export const CloudDrizzleFill = /*#__PURE__*/ forwardRef(function CloudDrizzleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cloud-drizzle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.5 2a7.5 7.5 0 0 1 6.965 4.715 6.502 6.502 0 0 1-.504 11.803A3 3 0 0 0 18.6 17.5c.255-.441.401-.954.401-1.5v-2a3 3 0 0 0-5.529-1.615A3 3 0 0 0 12 12c-.535 0-1.037.14-1.471.385A3 3 0 0 0 5 14v2c0 .546.146 1.059.401 1.5a3 3 0 0 0-.394 1.295 5.502 5.502 0 0 1 .11-10.62A7.5 7.5 0 0 1 7.434 3.97 7.47 7.47 0 0 1 12.5 2Z"/><path d="M9 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z"/><path d="M17 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z"/><path d="M13 15a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z"/><path d="M9 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z"/><path d="M17 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z"/><path d="M13 20a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z"/>
    </svg>
  );
});

export const CloudFogFill = /*#__PURE__*/ forwardRef(function CloudFogFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cloud-fog-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.5 4a7.5 7.5 0 0 1 6.965 4.715A6.5 6.5 0 0 1 16.5 21h-10a5.5 5.5 0 0 1-1.383-10.824A7.5 7.5 0 0 1 7.434 5.97 7.47 7.47 0 0 1 12.5 4Z"/>
    </svg>
  );
});

export const CloudRainHeavyFill = /*#__PURE__*/ forwardRef(function CloudRainHeavyFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cloud-rain-heavy-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.5 2a7.5 7.5 0 0 1 6.965 4.715 6.502 6.502 0 0 1-.504 11.803A3 3 0 0 0 18.6 17.5c.255-.441.401-.954.401-1.5v-2a3 3 0 0 0-5.529-1.615A3 3 0 0 0 12 12c-.535 0-1.037.14-1.471.385A3 3 0 0 0 5 14v2c0 .546.146 1.059.401 1.5a3 3 0 0 0-.394 1.295 5.502 5.502 0 0 1 .11-10.62A7.5 7.5 0 0 1 7.434 3.97 7.47 7.47 0 0 1 12.5 2Z"/><path d="M9 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z"/><path d="M17 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z"/><path d="M13 15a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z"/><path d="M9 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z"/><path d="M17 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z"/><path d="M13 20a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z"/>
    </svg>
  );
});

export const CloudSleetFill = /*#__PURE__*/ forwardRef(function CloudSleetFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-cloud-sleet-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M19.465 6.715a7.502 7.502 0 0 0-14.348 1.46 5.502 5.502 0 0 0-.11 10.62A3 3 0 0 1 5.763 17 3 3 0 0 1 5 15.001V15a3 3 0 0 1 5.895-.79 3 3 0 0 1 2.21 0A3.001 3.001 0 0 1 19 15v.001a3 3 0 0 1-1.34 2.5c.425.282.774.671 1.01 1.128a6.503 6.503 0 0 0 .795-11.914Z"/><path d="M8 14a1 1 0 0 1 1 1v.001a1 1 0 1 1-2 0V15a1 1 0 0 1 1-1Z"/><path d="M16 14a1 1 0 0 1 1 1v.001a1 1 0 1 1-2 0V15a1 1 0 0 1 1-1Z"/><path d="M12 16a1 1 0 0 1 1 1v.001a1 1 0 1 1-2 0V17a1 1 0 0 1 1-1Z"/><path d="M8 18a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/><path d="M16 19a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/><path d="M12 20a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/>
    </svg>
  );
});

export const CloudsFill = /*#__PURE__*/ forwardRef(function CloudsFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-clouds-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12.5 4a7.5 7.5 0 0 1 6.965 4.715A6.5 6.5 0 0 1 16.5 21h-10a5.5 5.5 0 0 1-1.383-10.824A7.5 7.5 0 0 1 7.434 5.97 7.47 7.47 0 0 1 12.5 4Z"/>
    </svg>
  );
});

export const MoonStarsFill = /*#__PURE__*/ forwardRef(function MoonStarsFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-moon-stars-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10v-.038a1 1 0 0 0-1.846-.53 5.5 5.5 0 1 1-7.586-7.586A1 1 0 0 0 12.038 2z"/>
    </svg>
  );
});

export const ShieldLockFill = /*#__PURE__*/ forwardRef(function ShieldLockFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-shield-lock-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M13.26 1.427a4 4 0 0 0-2.717 0L5.155 3.373a4 4 0 0 0-2.638 3.608l-.127 3.31a12 12 0 0 0 6.047 10.885l1.52.867a4 4 0 0 0 3.887.042l1.489-.806a12 12 0 0 0 6.25-11.472l-.228-2.95a4 4 0 0 0-2.63-3.456z"/>
    </svg>
  );
});

export const SkipEndFill = /*#__PURE__*/ forwardRef(function SkipEndFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-skip-end-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M6.5 5.5 16 12 6.5 18.5Z"/>
      <rect x="17.8" y="5.5" width="2.6" height="13" rx="1.3"/>
    </svg>
  );
});

export const SkipStartFill = /*#__PURE__*/ forwardRef(function SkipStartFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-skip-start-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <rect x="3.6" y="5.5" width="2.6" height="13" rx="1.3"/>
      <path d="M17.5 5.5 8 12 17.5 18.5Z"/>
    </svg>
  );
});

export const SlashCircleFill = /*#__PURE__*/ forwardRef(function SlashCircleFill({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-slash-circle-fill', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M1.85 12C1.85 6.394 6.394 1.85 12 1.85c2.442 0 4.684.864 6.435 2.3L4.15 18.437A10.1 10.1 0 0 1 1.85 12Z"/><path d="M5.564 19.85A10.1 10.1 0 0 0 12 22.15c5.605 0 10.15-4.544 10.15-10.15 0-2.442-.864-4.684-2.3-6.435z"/>
    </svg>
  );
});

export const Sliders = /*#__PURE__*/ forwardRef(function Sliders({ color = 'currentColor', size = '1em', title = null, className = '', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={color} className={['bi', 'bi-sliders', className].filter(Boolean).join(' ')} {...rest}>
      {title ? <title>{title}</title> : null}
      <path d="M10.899 2.116a5.3 5.3 0 0 1 2.203 0c.823.175 1.58.611 2.695 1.256l1.78 1.027c1.117.644 1.874 1.08 2.437 1.705a5.3 5.3 0 0 1 1.102 1.907c.26.8.26 1.674.26 2.961v2.056c0 1.287 0 2.16-.26 2.96a5.3 5.3 0 0 1-1.102 1.908c-.563.625-1.32 1.061-2.436 1.705l-1.781 1.027c-1.116.645-1.872 1.081-2.696 1.256a5.3 5.3 0 0 1-2.202 0c-.823-.175-1.58-.611-2.696-1.256l-1.78-1.027c-1.117-.644-1.874-1.08-2.437-1.705a5.3 5.3 0 0 1-1.102-1.907c-.26-.8-.26-1.674-.259-2.961v-2.056c0-1.287 0-2.16.26-2.96a5.3 5.3 0 0 1 1.101-1.908C4.55 5.48 5.306 5.043 6.422 4.4l1.781-1.027C9.32 2.727 10.076 2.29 10.9 2.116ZM12 9.9a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2Z"/>
    </svg>
  );
});
