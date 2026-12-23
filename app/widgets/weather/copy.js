/** Weather: the settings panel. The option values are what gets saved, so they stay as they are. */

export const WEATHER_COPY = {
  style: {
    label: 'Style',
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
  air: { label: 'Air quality' },
  sun: { label: 'Sunrise and sunset' },

  place: {
    label: 'Location',
    placeholder: 'Search a city',
    clearAria: 'Clear location',
    picked: (name) => `Weather for ${name}`,
    failed: 'Could not find your location. Search for your city.',
    auto: 'Using your location',
  },
};
