import { useEffect, useState } from 'react';
import { snackbar } from '../../components/ui/Snackbar';
import { addManualBirthday, loadManualBirthdays, removeManualBirthday } from '../../utilities/googleContacts';
import { OCCASIONS_COPY as COPY } from './copy';
import { occasionTitle } from './utils';

const CHANGED = 'manual_birthdays_changed'; // the add dialog says it too

const tellAll = () => globalThis.dispatchEvent(new CustomEvent(CHANGED));

/** The occasions somebody typed in, kept up to date in the card and in its settings. */
export const useOwnOccasions = () => {
  const [own, setOwn] = useState(loadManualBirthdays);
  useEffect(() => {
    const read = () => setOwn(loadManualBirthdays());
    globalThis.addEventListener(CHANGED, read);
    return () => globalThis.removeEventListener(CHANGED, read);
  }, []);
  return own;
};

/** Remove one, with a way back. */
export const removeOwn = (entry) => {
  removeManualBirthday(entry.id);
  tellAll();
  snackbar(COPY.removed(occasionTitle(entry)), {
    action: COPY.undo,
    onAction: () => {
      addManualBirthday(entry.name, entry.type, entry.month, entry.day);
      tellAll();
    },
  });
};
