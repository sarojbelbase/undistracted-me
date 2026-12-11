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
  cell: [0, 4],
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2], [3, 3]] },
};
