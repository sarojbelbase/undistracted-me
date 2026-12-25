/** Widgets: how they sit on the new tab. Each widget's own settings live on its card. */

export const widgets = {
  tab: {
    label: 'Widgets',
    hint: 'How widgets sit on the new tab',
    keywords: 'cards grid dashboard layout',
  },

  rows: {
    'arrange-widgets': {
      label: 'Arrange widgets',
      hint: {
        free: 'Widgets stay exactly where you drop them',
        compact: 'Widgets move up, so there are never gaps',
      },
      options: [
        { value: 'free', label: 'Free' },
        { value: 'compact', label: 'Packed' },
      ],
      keywords: 'grid layout free compact keep together snap position move drag order',
    },
    'dim-widgets': {
      label: 'Dim widgets',
      hint: 'They fade until you point at them, for a calmer page',
      keywords: 'fade hover opacity transparent hide distraction',
    },
    'clean-up-layout': {
      label: 'Clean up layout',
      hint: 'Closes the gaps once and keeps your order',
      action: 'Clean up',
      keywords: 'tidy organize organise align grid gaps pack',
      needs: 'arrange-widgets',
      locked: 'Packed never leaves a gap to close',
    },
    'reset-layout': {
      label: 'Reset layout',
      hint: 'Every widget back to its first place and size',
      action: 'Reset',
      keywords: 'restore original grid positions',
    },
  },

  text: {},
};
