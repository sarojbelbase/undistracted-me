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
  x: 41, y: 0, w: 7, h: 8,
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2]] },
  breakpoints: {
    md: { x: 0, y: 28, w: 8, h: 8 },
    sm: { x: 0, y: 32, w: 8, h: 10 },
    xs: { x: 0, y: 72, w: 8, h: 11 },
    xxs: { x: 0, y: 152, w: 8, h: 14 },
  },
};
