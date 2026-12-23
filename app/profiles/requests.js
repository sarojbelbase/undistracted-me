/**
 * Switches asked for by the service worker (a routine or the AI tool). It has no
 * localStorage, so an open page makes the switch, or the next one to open.
 */
import { REQUEST_KEY } from './keys';
import { kvGet, kvRemove } from './kv';
import { useProfilesStore } from './useProfilesStore';

/** Lets this page run its own part of the same routine first. */
const GRACE_MS = 1_500;
/** An old request would be a surprise by now. */
const FRESH_MS = 12 * 60 * 60 * 1000;

async function take(request) {
  if (!request?.id) return;
  const store = useProfilesStore.getState();
  await store.load();
  const { profiles, activeId } = useProfilesStore.getState();
  const wanted = Date.now() - request.at < FRESH_MS && profiles.some((p) => p.id === request.id);
  if (!wanted || request.id === activeId) await kvRemove(REQUEST_KEY);
  else await store.switchTo(request.id, { source: request.source ?? 'routine' });
}

/** @returns {() => void} stop */
export function watchRequests() {
  kvGet(REQUEST_KEY).then((stored) => take(stored[REQUEST_KEY])).catch(() => {});
  const onChanged = globalThis.chrome?.storage?.onChanged;
  const listen = (changes, area) => {
    if (area === 'local' && changes[REQUEST_KEY]?.newValue) {
      const request = changes[REQUEST_KEY].newValue;
      setTimeout(() => take(request).catch(() => {}), GRACE_MS);
    }
  };
  onChanged?.addListener?.(listen);
  return () => onChanged?.removeListener?.(listen);
}
