export default {
  type: 'notes',
  title: 'Notes',
  category: 'planning',
  icon: 'StickyFill',
  description: 'Quick sticky note',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  x: 0, y: 18, size: { default: [2, 2], min: [1, 1], max: [6, 6] },
  breakpoints: {
    md: { x: 28, y: 8 },
    sm: { x: 12, y: 20 },
    xs: { x: 0, y: 58 },
    xxs: { x: 0, y: 102 },
  },
};
