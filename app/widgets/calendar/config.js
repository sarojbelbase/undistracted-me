export default {
  type: 'calendar',
  title: 'Calendar',
  category: 'planning',
  icon: 'Calendar3',
  description: 'Monthly calendar at a glance',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  x: 8, y: 0, size: { default: [3, 2], min: [1, 1], max: [6, 6] },
  breakpoints: {
    md: { x: 16, y: 8 },
    sm: { x: 0, y: 44 },
    xs: { x: 0, y: 42 },
    xxs: { x: 0, y: 82 },
  },
};
