/** Weather: the settings panel and the offline mark. The option values are what gets saved, so they stay as they are. */

export const WEATHER_COPY = {
  steps: {
    place: { label: 'Location', hint: 'Which place to show' },
    card: { label: 'Card', hint: 'What the card shows' },
  },

  style: {
    label: 'Style',
    description: 'Flat icon or a living sky',
    options: [
      { value: 'minimal', label: 'Minimal' },
      { value: 'expressive', label: 'Expressive' },
    ],
  },
  unit: {
    label: 'Temperature',
    options: [
      { value: 'metric', label: '°C' },
      { value: 'imperial', label: '°F' },
    ],
  },
  air: { label: 'Air quality', description: 'Adds how clean the air is' },
  sun: { label: 'Sunrise and sunset', description: 'Shows the one coming next' },

  empty: { title: 'No place yet', text: 'Pick one to see its weather', action: 'Pick a city' },
  failed: { title: 'No weather right now', action: 'Try again' },

  place: {
    mine: 'My location',
    unknown: 'Not found yet',
    placeholder: 'Search a city',
    searching: 'Searching',
    none: 'No city by that name',
    offline: 'No internet. Search works when you are back online.',
    failed: 'Could not find your location. Search for your city.',
  },
};
