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
      keywords: 'find web google',
    },
    'focus-top-sites': {
      label: 'Top sites',
      hint: 'Suggests sites you visit often as you type',
      keywords: 'shortcuts frequent history most visited',
      needs: 'focus-search-bar',
    },
    'focus-web-suggestions': {
      label: 'Web suggestions',
      // YouTube suggestions come from Google and Perplexity has none.
      hintFact: 'Sends what you type to Google or DuckDuckGo',
      keywords: 'predictions autocomplete',
      needs: 'focus-search-bar',
    },
    'focus-sites': {
      label: 'Bookmarks',
      hint: 'Your saved sites under the search bar',
      keywords: 'sites links shortcuts quick launch favorites speed dial bookmark',
    },
    'focus-tasks': {
      label: 'Tasks',
      hint: 'In the bottom right corner',
      keywords: 'tasks pill todo to do list google checklist',
    },
    'focus-panel-pomodoro': {
      label: PANEL_NAMES.pomodoro,
      hint: 'While a session is running',
      keywords: 'panel session timer progress bar',
    },
    'focus-panel-event': {
      label: PANEL_NAMES.event,
      keywords: 'panel meeting agenda upcoming calendar',
    },
    'focus-panel-occasion': {
      label: PANEL_NAMES.occasion,
      hint: 'Birthdays and anniversaries',
      keywords: 'panel birthday anniversary upcoming',
    },
    'focus-panel-stock': {
      label: PANEL_NAMES.stock,
      hint: 'From your Stock widget, if you have one',
      keywords: 'panel share market nepal nepse stock price',
    },
    'focus-panel-spotify': {
      label: PANEL_NAMES.spotify,
      hint: 'Spotify, YouTube or SoundCloud',
      keywords: 'panel music player song media browser youtube',
    },
    'focus-background': {
      label: 'Background',
      options: [
        { value: 'same', label: 'Same as widgets' },
        { value: 'curated', label: 'Photos' },
        { value: 'custom', label: 'Image link' },
      ],
      keywords: 'wallpaper image picture photo same match mirror canvas source curated custom url',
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
