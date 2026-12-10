/**
 * Shared state for the flow editor's canvas and step forms.
 *
 * The step tree is recursive (blocks hold lanes of steps), so everything a
 * node needs (what is open, what failed, how to edit) comes through context
 * instead of a long prop chain.
 *
 * @since 5.4.0
 */
import { createContext, useContext } from 'react';

export const EditorContext = createContext(null);

export function useEditor() {
  const value = useContext(EditorContext);
  if (!value) throw new Error('useEditor must be used inside the flow editor');
  return value;
}
