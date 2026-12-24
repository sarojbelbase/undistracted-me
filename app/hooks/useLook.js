/**
 * The settings a look is made of, for whoever builds variables from it
 * (theme/paint.js). One stable object until one of them changes.
 */
import { useShallow } from 'zustand/react/shallow';
import { useSettingsStore } from '../store/useSettingsStore';

const pick = ({ cardStyle, accent, palette, retroAccent }) => ({ cardStyle, accent, palette, retroAccent });

export const useLook = () => useSettingsStore(useShallow(pick));
