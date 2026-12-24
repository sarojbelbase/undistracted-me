/** Appearance: theme, widget style, accent color and the new tab background. */

import { CARD_STYLES } from '../../../theme/profiles';

export const appearance = {
  tab: {
    label: 'Appearance',
    hint: 'Theme, widget style, color and background',
    keywords: 'look design customize customise personalize',
  },

  rows: {
    theme: {
      label: 'Theme',
      hint: 'Auto follows sunrise and sunset',
      options: [
        { value: 'light', label: 'Light' },
        { value: 'auto', label: 'Auto' },
        { value: 'dark', label: 'Dark' },
      ],
      keywords: 'mode night day auto automatic black white',
    },
    'widget-style': {
      label: 'Widget style',
      // The names live in theme/profiles.js, which the tour and Routines read too.
      options: CARD_STYLES.map(({ id, label }) => ({ value: id, label })),
      keywords: 'card look surface blur transparent',
    },
    accent: {
      label: 'Accent color',
      keywords: 'color colour highlight tint palette buttons links',
    },
    background: {
      label: 'Background',
      options: [
        { value: 'solid', label: 'Plain' },
        { value: 'orb', label: 'Motion' },
        { value: 'photo', label: 'Photos' },
        { value: 'custom', label: 'Image link' },
      ],
      keywords: 'wallpaper image picture photo color canvas colour gradient animated solid custom url',
    },
    'background-focus': {
      label: 'Same in Focus Mode',
      hint: {
        same: 'One background for both',
        photo: 'Shows a photo there, plain and motion are for widgets',
        own: 'Focus Mode has its own background',
      },
      keywords: 'wallpaper photo background match sync mirror both focus mode',
    },
  },

  text: {},
};
