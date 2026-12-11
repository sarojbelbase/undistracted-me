export default {
  type: 'dateToday',
  title: 'Date Today',
  category: 'time',
  icon: 'CalendarDateFill',
  description: 'English & Nepali date display',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  cell: [5, 0],
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2]] },
};
