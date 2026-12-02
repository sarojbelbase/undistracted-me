import { useSyncExternalStore } from 'react';
import { getSnapshot, subscribe } from './subscriptionsStore';

/**
 * useSubscriptions() → { items, meta, hydrated }
 * React binding to subscriptionsStore via useSyncExternalStore. New or edited
 * subscriptions appear live (storage.onChanged → snapshot update → re-render).
 */
export function useSubscriptions() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
