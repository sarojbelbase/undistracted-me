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
  x: 24, y: 20, w: 8, h: 8,
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2]] },
  breakpoints: {
    md: { x: 24, y: 0, w: 8, h: 8 },
    sm: { x: 16, y: 0, w: 8, h: 10 },
    xs: { x: 0, y: 11, w: 8, h: 11 },
    xxs: { x: 0, y: 28, w: 8, h: 14 },
  },
};
