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
        free: 'Widgets stay where you drop them',
        compact: 'Gaps close after every move',
      },
      options: [
        { value: 'free', label: 'Free' },
        { value: 'compact', label: 'Packed' },
      ],
      keywords: 'grid layout free compact keep together snap position move drag order',
    },
    'dim-widgets': {
      label: 'Dim widgets',
      hint: 'Faded until you point at them',
      keywords: 'fade hover opacity transparent hide distraction',
    },
    'clean-up-layout': {
      label: 'Clean up layout',
      hint: 'Closes the gaps once',
      action: 'Clean up',
      keywords: 'tidy organize organise align grid gaps pack',
    },
    'reset-layout': {
      label: 'Reset layout',
      hint: 'Back to the default places and sizes',
      action: 'Reset',
      keywords: 'restore original grid positions',
    },
  },

  text: {},
};
