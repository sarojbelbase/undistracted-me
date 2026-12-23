/**
 * The light settings tabs, as one lazy chunk (Settings.jsx).
 *
 * One chunk on purpose: they are small, and a chunk for each would only make the
 * bundler cut the icons and controls they share with the canvas into more tiny
 * files that every new tab has to load.
 */
export { Widgets } from './Widgets';
export { FocusMode } from './FocusMode';
export { BlockedSites } from './BlockedSites';
export { Notch } from './Notch';
export { Notifications } from './Notifications';
export { Accounts } from './Accounts';
export { About } from './About';
