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
  x: 18, y: 0, w: 8, h: 8,
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2]] },
  breakpoints: {
    md: { x: 8, y: 0, w: 8, h: 8 },
    sm: { x: 8, y: 0, w: 8, h: 10 },
    xs: { x: 8, y: 0, w: 8, h: 11 },
    xxs: { x: 0, y: 14, w: 8, h: 14 },
  },
};
