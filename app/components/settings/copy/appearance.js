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
      hint: {
        light: 'Bright and clear, all day',
        auto: 'Light by day, dark once the sun is down',
        dark: 'Easy on the eyes, all day',
      },
      options: [
        { value: 'light', label: 'Light' },
        { value: 'auto', label: 'Auto' },
        { value: 'dark', label: 'Dark' },
      ],
      keywords: 'mode night day auto automatic black white',
    },
    'widget-style': {
      label: 'Widget style',
      hint: {
        paper: 'Warm paper with a soft grain',
        glass: 'Frosted glass that lets the background through',
        comic: 'Thick ink and loud colors, like a comic book',
      },
      // The names live in theme/profiles.js, which the tour and Routines read too.
      options: CARD_STYLES.map(({ id, label }) => ({ value: id, label })),
      keywords: 'card look surface blur transparent',
    },
    accent: {
      label: 'Accent color',
      hint: {
        own: 'Buttons, links and whatever should catch your eye',
        theme: 'Set by the theme palette you picked as background',
      },
      keywords: 'color colour highlight tint palette buttons links',
    },
    background: {
      label: 'Background',
      hint: {
        solid: 'A quiet tint of your accent color',
        orb: 'Soft light that drifts slowly',
        theme: 'A palette for the whole page, Focus Mode too',
        photo: 'A photo behind your widgets',
        custom: 'Your own picture, from its link',
      },
      options: [
        { value: 'solid', label: 'Plain' },
        { value: 'orb', label: 'Motion' },
        { value: 'theme', label: 'Theme' },
        { value: 'photo', label: 'Photos' },
        { value: 'custom', label: 'Image link' },
      ],
      keywords: 'wallpaper image picture photo color canvas colour gradient animated solid custom url theme palette nord carbon mono black white catppuccin rose pine dracula tokyo night everforest monokai terminal green gruvbox solarized',
    },
    'background-focus': {
      label: 'Same in Focus Mode',
      hint: {
        same: 'One background for both',
        photo: 'Focus Mode always shows a photo',
        own: 'Focus Mode has its own background',
      },
      keywords: 'wallpaper photo background match sync mirror both focus mode',
    },
  },

  text: {
    palette: 'Theme palette',
  },
};
