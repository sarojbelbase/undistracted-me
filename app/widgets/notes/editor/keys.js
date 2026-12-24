/** The keys of the note editor, and how they are written on this computer. */
const isMac = /Mac|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent ?? '');

/** `mod('B')` is ⌘B on a Mac and Ctrl+B elsewhere. */
export const mod = (key) => (isMac ? `⌘${key}` : `Ctrl+${key}`);
export const modShift = (key) => (isMac ? `⇧⌘${key}` : `Ctrl+Shift+${key}`);
export const isMod = (event) => (isMac ? event.metaKey : event.ctrlKey) && !event.altKey;
