/**
 * Seeds the widget instances store with the starter widget set on fresh
 * install (empty localStorage) or after a reset.
 *
 * Lives in its own file to break the circular import chain:
 *   useWidgetInstancesStore → widgets → Widget.jsx → useWidgetSettings → useWidgetInstancesStore
 *
 * This file is imported by App.jsx (the top of the tree): nothing in the
 * widgets/ or store/ directories imports it back, so there is no cycle.
 */

import { WIDGET_REGISTRY } from '../widgets';
import { CURRENT_PLATFORM } from '../constants/env';
import { useWidgetInstancesStore } from './useWidgetInstancesStore';

const isSupportedOnPlatform = (widget) => {
  const p = widget.platforms?.[CURRENT_PLATFORM];
  return !p || p.supported !== false;
};

/**
 * The starter set for a fresh install. Kept small on purpose: 20 widgets cost
 * about 45 to 65 MB more memory per new tab than a handful (perf audit F5).
 * People add more from the Quick Tour "Widgets" step or the widget catalog.
 */
export const DEFAULT_WIDGET_TYPES = Object.freeze([
  'clock',
  'dateToday',
  'weather',
  'quickAccess',
  'notes',
  'pomodoro',
]);

export const defaultWidgetInstances = () =>
  WIDGET_REGISTRY
    .filter((w) => DEFAULT_WIDGET_TYPES.includes(w.type))
    .filter((w) => w.enabled && isSupportedOnPlatform(w))
    .map((w) => ({ id: w.type, type: w.type }));

export const seedWidgetInstancesIfEmpty = () => {
  if (useWidgetInstancesStore.getState().instances.length > 0) return;
  useWidgetInstancesStore.setState({ instances: defaultWidgetInstances() });
};
