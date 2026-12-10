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
  x: 18, y: 0, size: { default: [2, 2], min: [1, 1], max: [3, 3] },
  breakpoints: {
    md: { x: 8, y: 0 },
    sm: { x: 8, y: 0 },
    xs: { x: 8, y: 0 },
    xxs: { x: 0, y: 14 },
  },
};
