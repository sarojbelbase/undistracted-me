export default {
  type: 'occasions',
  title: 'Occasions',
  category: 'planning',
  icon: 'BalloonFill',
  description: 'Birthdays, anniversaries & special occasions',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: 'partial', limitations: ['Google Contacts auto-sync unavailable'] },
    phone: { supported: 'partial', limitations: ['Google Contacts auto-sync unavailable'] },
  },
  x: 16, y: 8, size: { default: [2, 2], min: [1, 1], max: [4, 4] },
  breakpoints: {
    md: { x: 0, y: 18 },
    sm: { x: 12, y: 44 },
    xs: { x: 0, y: 97 },
    xxs: { x: 0, y: 134 },
  },
};
