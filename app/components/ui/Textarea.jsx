import React from 'react';
import { useAutoFocus } from './useAutoFocus';

/**
 * Textarea: the single multi-line text primitive, the counterpart of
 * `<Input unstyled>`. Renders a plain <textarea> and leaves all visuals to the
 * caller's `className` / `style`; the global form-field rules in `_reset` and
 * `_paper` still apply to it. All props are forwarded.
 */
export const Textarea = React.forwardRef(function Textarea(props, ref) {
  const textareaRef = useAutoFocus(ref, props.autoFocus);
  return <textarea ref={textareaRef} {...props} />;
});
