import { useEffect, useMemo, useState } from 'react';
import {
  findCountdownId,
  findCountdownIds,
  loadCustom,
  loadPinned,
  pinMatches,
  savePinned,
} from './utils';
import { COUNTDOWN_COPY } from './copy';
import { useWidgetInstancesStore } from '../../store/useWidgetInstancesStore';

/**
 * usePinToCountdown(events?): the Events widgets' single entry point for the
 * "pin this event to a countdown face" action.
 *
 * The old flow targeted exactly one countdown via `findCountdownId` + the
 * single-id `useCountdownPin`. That fell apart once a user added a second
 * Countdown widget: the Events widgets could only reach the primary instance,
 * and an event pinned to the other instance looked unpinned. This hook fixes
 * both by enumerating every countdown instance and offering a chooser.
 *
 * Returns:
 *   countdownIds        : all countdown instance ids (stable order)
 *   isPinned(entry)     : entry is pinned to the primary countdown (normal state)
 *   isPinnedElsewhere(entry): entry is pinned to some *other* countdown
 *   pin(entry)          : apply the 0/1/N behavior (see below)
 *   chooser             : { entryTitle, options, onSelect, onClose } | null
 *                         (non-null while a multi-countdown choice is pending)
 *
 * `pin(entry)` behavior:
 *   - 0 countdowns          : no-op (callers hide the affordance anyway)
 *   - pinned to primary     : clear the pin (unchanged toggle-off behavior)
 *   - 1 countdown           : pin directly (unchanged single-instance behavior)
 *   - 2+ countdowns         : open the chooser; selecting the already-pinned
 *                             countdown clears, selecting another re-pins
 *
 * Pin reads happen via `loadPinned` at render/action time (cheap localStorage
 * reads, never writes during render). A broadcast listener bumps a tick to force
 * a re-render on any pin write. This keeps the hook free of any effect ->
 * setState -> render loop even when `instances` is an unstable reference (for
 * example a mocked store returning a fresh array every call).
 *
 * `events` (optional) is the merged local + calendar event list, used only to
 * resolve a human-readable face label for event pins in the chooser. Custom
 * pins resolve their label from `loadCustom()`.
 */
export function usePinToCountdown(events = []) {
  const instances = useWidgetInstancesStore((s) => s.instances);

  const countdownIds = useMemo(() => findCountdownIds(instances), [instances]);
  const primaryId = useMemo(() => findCountdownId(instances), [instances]);

  // Tick bumped on every cross-widget pin broadcast so this hook's consumers
  // re-render and re-read the freshly written pin state.
  const [, setTick] = useState(0);
  useEffect(() => {
    const handler = () => setTick((t) => t + 1);
    globalThis.addEventListener('countdown_pinned_changed', handler);
    return () => globalThis.removeEventListener('countdown_pinned_changed', handler);
  }, []);

  // The entry currently awaiting a chooser decision (null = no chooser open).
  const [pendingEntry, setPendingEntry] = useState(null);

  const pinnedCountdownId = (entry) => {
    for (const id of countdownIds) {
      if (pinMatches(loadPinned(id), entry)) return id;
    }
    return null;
  };

  const isPinned = (entry) => !!(primaryId && pinMatches(loadPinned(primaryId), entry));

  const isPinnedElsewhere = (entry) => {
    const ownerId = pinnedCountdownId(entry);
    return !!ownerId && ownerId !== primaryId;
  };

  // Persist + broadcast in one step (the broadcast listener above re-renders).
  const writePin = (id, entry) => {
    savePinned(id, entry);
    globalThis.dispatchEvent(new Event('countdown_pinned_changed'));
  };

  const pin = (entry) => {
    if (countdownIds.length === 0) return;

    // Pinned to the targeted countdown: the row shows "Unpin", so clearing
    // here keeps that affordance working even with multiple countdowns.
    if (primaryId && pinMatches(loadPinned(primaryId), entry)) {
      writePin(primaryId, null);
      return;
    }

    if (countdownIds.length === 1) {
      writePin(countdownIds[0], entry);
      return;
    }

    // 2+ countdowns: ask which one (also handles "pinned elsewhere" re-pins).
    setPendingEntry(entry);
  };

  const choose = (id) => {
    if (!pendingEntry) return;
    // Selecting the countdown this entry is already pinned to clears the pin;
    // any other selection re-pins.
    writePin(id, pinMatches(loadPinned(id), pendingEntry) ? null : pendingEntry);
    setPendingEntry(null);
  };

  const cancelChooser = () => setPendingEntry(null);

  let chooser = null;
  if (pendingEntry) {
    const options = countdownIds.map((id, index) => {
      const pinned = loadPinned(id);
      let face = null;
      if (pinned?.type === 'custom') {
        face = loadCustom().find((c) => c.id === pinned.id)?.title ?? null;
      } else if (pinned?.type === 'event') {
        face = events.find((e) => e.id === pinned.eventId)?.title ?? null;
      } else if (pinned?.type === 'task' || pinned?.type === 'occasion') {
        // Task/occasion pins are snapshots carrying their own title.
        face = pinned.title ?? null;
      }
      return {
        id,
        name: COUNTDOWN_COPY.pin.name(index + 1),
        face,
        current: pinMatches(pinned, pendingEntry),
      };
    });

    let entryTitle = null;
    if (pendingEntry.type === 'event') {
      entryTitle = events.find((e) => e.id === pendingEntry.eventId)?.title ?? null;
    } else if (pendingEntry.type === 'task' || pendingEntry.type === 'occasion') {
      entryTitle = pendingEntry.title ?? null;
    } else {
      entryTitle = loadCustom().find((c) => c.id === pendingEntry.id)?.title ?? null;
    }

    chooser = { entryTitle, options, onSelect: choose, onClose: cancelChooser };
  }

  return { countdownIds, isPinned, isPinnedElsewhere, pin, chooser };
}
