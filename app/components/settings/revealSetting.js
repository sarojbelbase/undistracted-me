/**
 * Land on one setting: centre it in the settings pane, move focus there and tint
 * it for a moment.
 *
 * `[data-setting]` marks a row (SettingsRow and SettingsSection take it as
 * `anchor`). A row that a switch keeps hidden has a fallback, normally that
 * switch, so a jump never ends on nothing.
 */

// Some tabs read chrome.storage before their rows exist. A few frames cover
// that; after them the row is really hidden and the fallback is the answer.
const MAX_FRAMES = 10;
const FLASH_MS = 1800;
const EDGE = 20;

/**
 * @param {HTMLElement | null} scroller  the settings pane
 * @param {string} id                    anchor to land on
 * @param {string | null} [fallback]     anchor to use while `id` is hidden
 * @returns {() => void} cancels a pending jump
 */
export function revealSetting(scroller, id, fallback = null) {
  let frame = 0;
  const find = (anchor) => anchor && scroller?.querySelector(`[data-setting="${anchor}"]`);

  const land = (row) => {
    // Only the pane scrolls. scrollIntoView would also move the dialog's
    // clipped ancestors.
    const top = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    const space = (scroller.clientHeight - row.offsetHeight) / 2;
    scroller.scrollTop += top - Math.max(EDGE, space);

    // Focus the row, not its control: Tab then reaches the control, and an Enter
    // key that is still held down cannot press it.
    row.tabIndex = -1;
    row.focus({ preventScroll: true });
    row.classList.add('settings-flash');
    setTimeout(() => row.classList.remove('settings-flash'), FLASH_MS);
  };

  const look = (tries) => {
    const row = find(id) || (tries >= MAX_FRAMES && find(fallback));
    if (row) land(row);
    else if (tries < MAX_FRAMES) frame = requestAnimationFrame(() => look(tries + 1));
  };

  look(0);
  return () => cancelAnimationFrame(frame);
}
