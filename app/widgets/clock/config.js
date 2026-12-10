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
  x: 0, y: 0, size: { default: [2, 2], min: [1, 1], max: [4, 3] },
  breakpoints: {
    md: { x: 0, y: 0 },
    sm: { x: 0, y: 0 },
    xs: { x: 0, y: 0 },
    xxs: { x: 0, y: 0 },
  },
};
