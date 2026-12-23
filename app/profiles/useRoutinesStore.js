/**
 * The routines of the profile in use.
 *
 * Kept in localStorage as a plain list, which sync carries to your other
 * devices. The service worker gets the part it can run while no tab is open.
 */
import { create } from 'zustand';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { mirrorState, writeMirror } from '../utilities/mirrorStorage';
import { migrateOldProfiles } from './fromV5';
import { normalizeRoutine, normalizeRoutines, reduceRoutinesForSw } from './routines';

migrateOldProfiles(); // before the first read

const KEY = STORAGE_KEYS.ROUTINES;

function read() {
  try {
    return normalizeRoutines(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return [];
  }
}

const mirror = (routines, write = writeMirror) =>
  write({ [STORAGE_KEYS.ROUTINES_SW]: reduceRoutinesForSw(routines) });

export const useRoutinesStore = create((set, get) => {
  const save = (routines) => {
    set({ routines });
    try {
      localStorage.setItem(KEY, JSON.stringify(routines));
    } catch { /* full: kept until the tab closes */ }
    mirror(routines);
  };
  return {
    routines: read(),
    /** Add a routine, or replace the one with the same id. */
    saveRoutine: (raw) => {
      const routine = normalizeRoutine(raw);
      if (!routine) return;
      const { routines } = get();
      save(routines.some((r) => r.id === routine.id)
        ? routines.map((r) => (r.id === routine.id ? routine : r))
        : [...routines, routine]);
    },
    setRoutines: (routines) => save(normalizeRoutines(routines)),
    removeRoutine: (id) => save(get().routines.filter((r) => r.id !== id)),
    /** Another tab or sync changed the stored list. */
    reload: () => {
      const routines = read();
      set({ routines });
      mirror(routines, mirrorState);
    },
  };
});

/** Repeated by every new tab, written only when it differs. */
export const mirrorRoutines = () => mirror(useRoutinesStore.getState().routines, mirrorState);
