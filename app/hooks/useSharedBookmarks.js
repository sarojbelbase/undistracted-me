/**
 * The shared bookmark list (`um_bookmarks`) as React state.
 *
 * Reads once on mount and re-reads when another surface changes it: the popup,
 * a bookmark widget, cross-device sync or another tab (`onBookmarksChanged`).
 * The returned array only changes identity when the stored list changes, so it
 * is safe as an effect dependency.
 *
 * @since 5.3.0
 */

import { useEffect, useState } from 'react';
import { loadBookmarks, onBookmarksChanged } from '../data/sharedBookmarks';

const sameList = (a, b) =>
  a.length === b.length &&
  a.every((bm, i) => bm.url === b[i].url && bm.title === b[i].title && bm.iconMode === b[i].iconMode);

export function useSharedBookmarks() {
  const [list, setList] = useState(loadBookmarks);

  useEffect(
    () =>
      onBookmarksChanged(() => {
        const next = loadBookmarks();
        setList((prev) => (sameList(prev, next) ? prev : next));
      }),
    [],
  );

  return list;
}
