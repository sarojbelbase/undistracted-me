/** Appearance: theme, widget style, its colors and the new tab background. */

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
      // The names are in theme/profiles.js, which the tour and Routines read too.
      hint: {
        paper: 'Warm paper with a soft grain',
        glass: 'Frosted glass that lets the background through',
        retro: 'Old print colors. Each widget has its own, in its menu.',
        solid: 'One set of colors for everything, Focus Mode and notes too',
      },
      keywords: 'card look surface blur transparent paper glass retro comic solid flat plain theme palette colors nord carbon mono black white catppuccin rose pine dracula tokyo night everforest monokai terminal green gruvbox solarized',
    },
    accent: {
      label: 'Accent color',
      hint: 'Buttons, links and whatever should catch your eye',
      keywords: 'color colour highlight tint palette buttons links',
      needs: 'widget-style',
      locked: {
        retro: 'Retro keeps the accent you used last. Switch style to change it.',
        solid: 'Solid has its own accent. Yours is back in any other style.',
      },
    },
    background: {
      label: 'Background',
      hint: {
        solid: 'A quiet tint of your accent color',
        retro: 'One quiet tone, so the widgets stand out',
        palette: 'The color of the palette you picked',
        orb: 'Soft light that drifts slowly',
        photo: 'A photo behind your widgets',
        custom: 'Your own picture, from its link',
      },
      options: [
        { value: 'solid', label: 'Plain' },
        { value: 'orb', label: 'Motion' },
        { value: 'photo', label: 'Photos' },
        { value: 'custom', label: 'Image link' },
      ],
      keywords: 'wallpaper image picture photo color canvas colour gradient animated solid custom url',
      needs: 'widget-style',
      locked: 'Solid fills the page with its own color. Yours is back in any other style.',
    },
    'background-focus': {
      label: 'Same in Focus Mode',
      hint: {
        same: 'One background for both',
        photo: 'Focus Mode always shows a photo',
        own: 'Focus Mode has its own background',
      },
      keywords: 'wallpaper photo background match sync mirror both focus mode',
      needs: 'widget-style',
      locked: 'Solid looks the same in Focus Mode already',
    },
  },

  text: {
    palette: 'Colors',
  },
};
