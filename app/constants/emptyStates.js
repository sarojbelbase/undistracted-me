/**
 * ─── Empty-state copy: single source of truth ───────────────────────────────
 *
 * One title, one sentence, at most one action button. No numbered steps, no
 * emoji. Rendered by `app/components/ui/EmptyState.jsx`.
 *
 * Structure (the "same structure" used everywhere):
 *   EMPTY_STATES.<widget>.<key> = { title: string, text: string }
 *
 * Widget faces (cramped cards) render with `size="sm"`; modal / expanded views
 * render with the default size. Dynamic copy (a search query, a folder name, a
 * time range) is interpolated at the call site and stays out of this map.
 */
export const EMPTY_STATES = Object.freeze({
  pocket: {
    all: {
      title: "Nothing saved yet.",
      text: "Select text on any page, right-click and choose Save to Pocket.",
    },
    widget: {
      title: "Nothing saved yet",
      text: "Select text on any page and Save to Pocket.",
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

  routines: {
    list: {
      title: "No routines yet",
      text: "Do something automatically when a time, place or website matches.",
    },
  },

  rss: {
    default: {
      title: "No headlines yet",
      text: "Select at least one source from Settings.",
    },
    custom: {
      title: "No headlines yet",
      text: "Import an OPML file with your feed URLs to get started.",
    },
  },

  occasions: {
    unconnected: {
      title: "No occasions yet",
      text: "Connect Google Contacts to sync birthdays or add them manually.",
    },
    empty: {
      title: "Nothing coming up",
      text: "No birthdays in your contacts.",
    },
  },

  events: {
    empty: {
      title: "No upcoming events",
      text: "Hit + to create one.",
    },
  },

  countdown: {
    empty: {
      title: "No countdowns yet",
      text: "Add events or open settings to create one.",
    },
  },

  expense: {
    empty: {
      title: "No expenses yet",
      text: "Add one below.",
    },
  },

  media: {
    empty: {
      title: "Nothing playing",
      text: "Open YouTube or SoundCloud in any tab.",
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
      title: "No pages watched yet",
      text: "Add a page to get notified when it changes.",
    },
    list: {
      title: "No pages watched yet",
      text: "Add a URL to watch for changes.",
    },
  },

  subscriptions: {
    widget: {
      title: "No subscriptions yet",
      text: "Add Netflix, Prime or anything else that bills you, and see what renews next.",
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
      text: "Add a task below to get started.",
    },
    local: {
      title: "No local tasks yet",
      text: "Add a task below and it stays on this device.",
    },
    google: {
      title: "No Google tasks yet",
      text: "Add a task below to create one in Google Tasks.",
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
