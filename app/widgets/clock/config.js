export default {
  type: 'clock',
  title: 'Clock',
  category: 'time',
  icon: 'ClockFill',
  description: 'Live clock with extra time zones',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  cell: [0, 0],
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2]] },
};
