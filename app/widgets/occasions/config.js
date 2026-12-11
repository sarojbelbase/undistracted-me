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
  cell: [4, 2],
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2]] },
};
