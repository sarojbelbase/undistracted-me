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
  x: 33, y: 0, size: { default: [2, 2], min: [1, 1], max: [4, 3] },
  breakpoints: {
    md: { x: 16, y: 0 },
    sm: { x: 0, y: 10 },
    xs: { x: 8, y: 11 },
    xxs: { x: 0, y: 42 },
  },
};
