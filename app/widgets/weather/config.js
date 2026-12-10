export default {
  type: 'weather',
  title: 'Weather',
  category: 'info',
  icon: 'CloudSunFill',
  description: 'Local weather & forecast',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  x: 24, y: 20, size: { default: [2, 2], min: [1, 1], max: [6, 6] },
  breakpoints: {
    md: { x: 24, y: 0 },
    sm: { x: 16, y: 0 },
    xs: { x: 0, y: 11 },
    xxs: { x: 0, y: 28 },
  },
};
