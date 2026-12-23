/**
 * The first import of every page that shows a profile: raises the write fence
 * and, when a switch was cut short, finishes it before anything is drawn.
 */
import { installFence } from './fence';
import { needsRecovery, recover } from './workspace';

installFence();

if (needsRecovery()) {
  document.documentElement.style.visibility = 'hidden'; // the page starts over
  recover();
}
