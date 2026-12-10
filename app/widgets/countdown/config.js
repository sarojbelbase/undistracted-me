export default {
  type: 'countdown',
  title: 'Countdown',
  category: 'time',
  icon: 'HourglassSplit',
  description: 'Count down to events or track time since milestones',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  x: 41, y: 0, size: { default: [2, 2], min: [1, 1], max: [4, 4] },
  breakpoints: {
    md: { x: 0, y: 28 },
    sm: { x: 0, y: 32 },
    xs: { x: 0, y: 72 },
    xxs: { x: 0, y: 152 },
  },
};
