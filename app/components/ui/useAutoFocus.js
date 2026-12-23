import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * Honour `autoFocus` every time a field appears: Preact leaves it to the
 * browser, which acts on it only once per page. Returns the ref for the field.
 */
export function useAutoFocus(ref, autoFocus) {
  const node = useRef(null);
  const setRef = useCallback((el) => {
    node.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) ref.current = el;
  }, [ref]);
  useLayoutEffect(() => {
    if (autoFocus) node.current?.focus();
  }, []);
  return setRef;
}
