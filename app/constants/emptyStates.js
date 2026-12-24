/**
 * ─── Empty-state copy: single source of truth ───────────────────────────────
 *
 * One title, one short line. Widget faces never carry an action button: the
 * header always has a plus for that. No numbered steps, no emoji. Rendered by `app/components/ui/EmptyState.jsx`.
 *
 * Structure (the "same structure" used everywhere):
 *   EMPTY_STATES.<widget>.<key> = { title: string, text: string }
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
    },
    widget: {
      title: "Nothing saved yet",
      text: "Use + or right-click a page.",
    },
    link: {
      title: "No links yet.",
      text: "Right-click a link or a page and choose Save to Pocket.",
    },
    sentence: {
      title: "No sentences yet.",
      text: "Select a sentence on any page and choose Save to Pocket.",
    },
    paragraph: {
      title: "No paragraphs yet.",
      text: "Select a few sentences on any page and choose Save to Pocket.",
    },
    code: {
      title: "No code yet.",
      text: "Select code on any page and choose Save to Pocket.",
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
      title: "No occasions yet",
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
    },
    unconnected: {
      title: "Nothing playing",
      text: "Play something or connect Spotify from the menu.",
    },
  },

  quickAccess: {
    empty: {
      title: "No top sites available",
      text: "Your most-visited sites will appear here.",
    },
    unsupported: {
      title: "Not supported outside the extension",
      text: "Open this page as the extension's new tab to see top sites.",
    },
  },

  watcher: {
    widget: {
      title: "No pages watched",
      text: "Use + to watch one.",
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
