import { isExtension } from '../utilities/isExtension';

/** What to do about it, which on the website is not always the same. */
export const nextStep = (state) => (isExtension() ? state.text : state.elsewhere ?? state.text);

/**
 * ─── Empty-state copy: single source of truth ───────────────────────────────
 *
 * One title, one short line. Widget faces never carry an action button: the
 * header always has a plus for that. No numbered steps, no emoji. Rendered by `app/components/ui/EmptyState.jsx`.
 *
 * Structure (the "same structure" used everywhere):
 *   EMPTY_STATES.<widget>.<key> = { title: string, text: string, elsewhere?: string }
 * `elsewhere` replaces the text on the website and on phones: read it with `nextStep`.
 *
 * Widget faces (cramped cards) render with `size="sm"`; modal / expanded views
 * render with the default size. Dynamic copy (a search query, a folder name, a
 * time range) is interpolated at the call site and stays out of this map.
 */
export const EMPTY_STATES = Object.freeze({
  // Anything that needs the internet and has nothing saved to show instead.
  offline: {
    title: "No internet",
    text: "This loads when you are back online.",
  },

  pocket: {
    all: {
      title: "Nothing saved yet.",
      text: "Select text on any page, right-click and choose Save to Pocket.",
      elsewhere: "Use + to save a link or some text.",
    },
    widget: {
      title: "Nothing saved yet",
      text: "Use + or right-click a page.",
      elsewhere: "Use + to add a link or some text.",
    },
    link: {
      title: "No links yet.",
      text: "Right-click a link or a page and choose Save to Pocket.",
      elsewhere: "Use + and paste a link.",
    },
    sentence: {
      title: "No sentences yet.",
      text: "Select a sentence on any page and choose Save to Pocket.",
      elsewhere: "Use + and paste a sentence.",
    },
    paragraph: {
      title: "No paragraphs yet.",
      text: "Select a few sentences on any page and choose Save to Pocket.",
      elsewhere: "Use + and paste a few sentences.",
    },
    code: {
      title: "No code yet.",
      text: "Select code on any page and choose Save to Pocket.",
      elsewhere: "Use + and paste some code.",
    },
  },

  rss: {
    default: {
      title: "No headlines yet",
      text: "Your sources have nothing new right now.",
    },
    custom: {
      title: "No sources chosen",
      text: "Pick what you like to read in Settings.",
    },
  },

  occasions: {
    unconnected: {
      title: "No special days yet",
      text: "Use + to add a birthday.",
    },
    empty: {
      title: "Nothing coming up",
      text: "No birthdays in your contacts.",
    },
  },

  events: {
    empty: {
      title: "No upcoming events",
      text: "Use + to add one.",
    },
  },

  countdown: {
    empty: {
      title: "No countdowns yet",
      text: "Use + to add one.",
    },
  },

  expense: {
    empty: {
      title: "No expenses yet",
      text: "Use + to add one.",
    },
  },

  media: {
    empty: {
      title: "Nothing playing",
      text: "Play something in any tab.",
      elsewhere: "Play something on Spotify.",
    },
    unconnected: {
      title: "Nothing playing",
      text: "Play something or connect Spotify from the menu.",
      elsewhere: "Connect Spotify from the menu.",
    },
  },

  quickAccess: {
    empty: {
      title: "No top sites available",
      text: "Your most-visited sites will appear here.",
    },
    elsewhere: {
      title: "Top sites needs the extension",
      text: "A website cannot see which sites you visit.",
    },
  },

  watcher: {
    widget: {
      title: "No pages watched",
      text: "Use + to watch one.",
    },
    elsewhere: {
      title: "Page Watcher needs the extension",
      text: "It looks at pages for you, also while this one is closed.",
    },
    list: {
      title: "No pages watched yet",
      text: "Add a page and hear about it when a price, a word or a part of it changes.",
    },
  },

  subscriptions: {
    widget: {
      title: "No subscriptions yet",
      text: "Use + to add one.",
    },
    empty: {
      title: "No subscriptions",
      text: "Track a recurring bill to see when it renews next.",
    },
    search: {
      title: "No matching subscriptions",
      text: "Try a different search.",
    },
  },

  tasks: {
    widget: {
      title: "No tasks yet",
      text: "Use + to add one.",
    },
    local: {
      title: "No local tasks yet",
      text: "Use Add to create one.",
    },
    google: {
      title: "No Google tasks yet",
      text: "Use Add to create one.",
    },
    googleUnconnected: {
      title: "Connect Google Tasks",
      text: "See and edit your Google Tasks alongside local ones.",
    },
    search: {
      title: "No matching tasks",
      text: "Try a different search.",
    },
  },
});
