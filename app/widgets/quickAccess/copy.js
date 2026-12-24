/** Quick access: the menu of a site and what happened to it. */

export const QUICK_ACCESS_COPY = {
  save: 'Save bookmark',
  saved: 'Already bookmarked',
  block: 'Block this site',
  blockFor: [
    { label: '30 minutes', mins: 30 },
    { label: '1 hour', mins: 60 },
    { label: '2 hours', mins: 120 },
    { label: '4 hours', mins: 240 },
    { label: '8 hours', mins: 480 },
    { label: 'Forever', mins: -1 },
  ],
  hide: "Don't show this site",

  done: {
    saved: (name) => `Bookmarked ${name}`,
    blocked: (name) => `Blocked ${name}`,
    hidden: (name) => `${name} is hidden`,
    undo: 'Undo',
  },
};
