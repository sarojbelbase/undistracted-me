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
  cell: [2, 0],
  size: { default: [3, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2], [3, 3]] },
};
