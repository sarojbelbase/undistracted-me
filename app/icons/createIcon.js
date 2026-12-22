/**
 * Icon factory: dooicons (cartoon-style) glyphs.
 *
 * Every icon in `app/icons/components/` is one call to `createIcon`. Each
 * renders an <svg> (viewBox 0 0 24 24) with the same API as before: color,
 * size, title, className, ref and any extra svg props. The `bi bi-<name>`
 * classes are kept.
 *
 * The shapes are stored as SVG markup strings and set with innerHTML instead of
 * one hand-written JSX component per icon: same DOM, a fraction of the bundle.
 * Stroke icons (third argument) use `stroke={color}` with `fill="none"`.
 *
 * The component is a plain function, not `forwardRef`: Preact 11 and React 19
 * keep `ref` in the props of function components, so a ref passed to an icon
 * still reaches the <svg> through `...rest`. Each icon lives in its own module
 * so the bundler puts it in the chunk that uses it (perf audit F9).
 *
 * @since 5.2.0
 */
import { createElement } from 'react';

const escapeTitle = (s) => String(s).replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));

export function createIcon(name, body, stroke) {
  const cls = `bi bi-${name}`;
  return function Icon({ color = 'currentColor', size = '1em', title = null, className = '', children: _children, ...rest }) {
    return createElement('svg', {
      xmlns: 'http://www.w3.org/2000/svg',
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: stroke ? 'none' : color,
      stroke: stroke ? color : undefined,
      className: className ? `${cls} ${className}` : cls,
      ...rest,
      dangerouslySetInnerHTML: { __html: title ? `<title>${escapeTitle(title)}</title>${body}` : body },
    });
  };
}
