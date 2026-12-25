/** Focus Mode: search, tasks, the panels and the background. */
import { PANEL_NAMES } from '../../../constants/copy';

export const focusMode = {
  tab: {
    label: 'Focus Mode',
    hint: 'Search, tasks, what to show and the background',
    keywords: 'zen minimal concentrate fullscreen',
  },

  rows: {
    'focus-search-bar': {
      label: 'Search bar',
      hint: 'Look something up without going back to your widgets',
      keywords: 'find web google',
    },
    'focus-top-sites': {
      label: 'Top sites',
      hint: 'The sites you visit most come up as you type',
      elsewhere: 'Needs the extension. A website cannot see which sites you visit.',
      keywords: 'shortcuts frequent history most visited',
      needs: 'focus-search-bar',
      locked: 'The search bar is off, so there is nowhere to type',
    },
    'focus-web-suggestions': {
      label: 'Web suggestions',
      // YouTube suggestions come from Google and Perplexity has none.
      hintFact: 'Finishes your search for you. Google or DuckDuckGo sees what you type.',
      keywords: 'predictions autocomplete',
      needs: 'focus-search-bar',
      locked: 'The search bar is off, so there is nowhere to type',
    },
    'focus-history': {
      label: 'Browser history',
      // The browser asks for the history permission when this is turned on.
      hintFact: 'Pages you visited, as you type. Your browser asks first.',
      elsewhere: 'Needs the extension. A website cannot read your history.',
      keywords: 'history visited pages past browsing search',
    },
    'focus-sites': {
      label: 'Your sites',
      hint: 'Up to 10 bookmarks and top sites under the search bar',
      elsewhere: 'Up to 10 bookmarks under the search bar. Top sites need the extension.',
      keywords: 'sites links shortcuts quick launch favorites speed dial bookmarks top sites tiles',
    },
    'focus-heap': {
      label: 'Memory',
      hint: 'How much memory this page uses, at the top. Chrome only.',
      keywords: 'memory heap ram usage performance',
    },
    'focus-tasks': {
      label: 'Tasks',
      hint: 'Your list, tucked away in the bottom right corner',
      keywords: 'tasks pill todo to do list google checklist',
    },
    'focus-panel-pomodoro': {
      label: PANEL_NAMES.pomodoro,
      hint: 'How long is left, while a session runs',
      keywords: 'panel pomodoro session progress bar',
    },
    'focus-panel-event': {
      label: PANEL_NAMES.event,
      hint: 'What is coming up, so you can lose track of time',
      keywords: 'panel meeting agenda upcoming calendar',
    },
    'focus-panel-occasion': {
      label: PANEL_NAMES.occasion,
      hint: 'The next birthday or anniversary, before it is too late',
      keywords: 'panel occasions birthday anniversary upcoming',
    },
    'focus-panel-stock': {
      label: PANEL_NAMES.stock,
      hint: 'The price from your Stocks widget',
      keywords: 'panel share market nepal nepse stock price',
    },
    'focus-panel-spotify': {
      label: PANEL_NAMES.spotify,
      hint: 'What plays on Spotify, YouTube or SoundCloud',
      elsewhere: 'What plays on Spotify. Other tabs need the extension.',
      keywords: 'panel music player song media browser youtube',
    },
    'focus-background': {
      label: 'Background',
      hint: {
        same: 'What you already see behind your widgets',
        noPhoto: 'Your widgets have no photo, so this is the default one',
        retro: 'The plain tone of Retro, like behind your widgets',
        photo: 'Calm photos, picked by you',
        custom: 'Your own picture, from its link',
      },
      options: [
        { value: 'same', label: 'Same as widgets' },
        { value: 'photo', label: 'Photos' },
        { value: 'custom', label: 'Image link' },
      ],
      keywords: 'wallpaper image picture photo same match mirror canvas source curated custom url',
      needs: 'widget-style',
      locked: 'Solid uses its own colors here too. Any other style can have a photo.',
    },
  },

  text: {
    googleTasks: {
      label: 'Google Tasks',
      hint: 'Connect Google to see your task lists',
      action: 'Open Accounts',
    },
    panels: 'What to show',
    panelsNote: 'Empty ones stay hidden',
    showAll: 'Show all',
    hideAll: 'Hide all',
  },
};
