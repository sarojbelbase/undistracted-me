/**
 * Every Settings tab's words, by tab id. Search and the rail read this.
 *
 * Add a setting: add an entry under `rows` in its tab's file, keyed by the
 * row's `data-setting` anchor. A row takes:
 *   label        the name, on screen and in search (the only one required)
 *   title        only when the screen shows a shorter name than search
 *   hint         a string or one per option: { free: '…', compact: '…' }
 *   options      [{ value, label }], ready for SegmentedControl and Select
 *   action       the words on its button
 *   placeholder, aria, empty
 *   keywords     other words people search for, old names included
 *   needs        the anchor that has to be on before this row shows
 * Then render it with `rowProps(rows, anchor)` from read.js. Search finds it.
 *
 * Every other word a tab says sits under `text`.
 */
import { about } from './about';
import { accounts } from './accounts';
import { ai } from './ai';
import { appearance } from './appearance';
import { blockedSites } from './blockedSites';
import { focusMode } from './focusMode';
import { general } from './general';
import { notch } from './notch';
import { notifications } from './notifications';
import { profiles } from './profiles';
import { widgets } from './widgets';

// Routines and Flows keep their words in their own lazy chunks (routines/copy.js
// and flows/copy.js), so only the rail name and the search words live here.
export const routines = {
  tab: {
    label: 'Routines',
    hint: 'Let things happen on their own',
    keywords: 'automation automate automatically trigger schedule action when then time place website',
  },
};
export const flows = {
  tab: {
    label: 'Flows',
    hint: 'Record steps in a tab and run them again',
    keywords: 'macro automation automate replay login script',
  },
};

export const COPY = {
  general,
  appearance,
  widgets,
  focusMode,
  blockedSites,
  notch,
  notifications,
  profiles,
  routines,
  flows,
  ai,
  accounts,
  about,
};
