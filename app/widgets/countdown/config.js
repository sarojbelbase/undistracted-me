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
  cell: [9, 4],
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2]] },
};
