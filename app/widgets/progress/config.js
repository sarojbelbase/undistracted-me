export default {
  type: 'progress',
  title: 'Progress',
  category: 'time',
  icon: 'BarChartFill',
  description: 'Visual progress bar for the day',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  cell: [9, 0],
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2]] },
};
