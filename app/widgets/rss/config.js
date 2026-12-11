export default {
  type: 'rss',
  title: 'News Feed',
  category: 'info',
  icon: 'Rss',
  description: 'RSS news headlines',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true, limitations: ['Background sync unavailable on web'] },
    phone: { supported: true, limitations: ['Background sync unavailable on mobile'] },
  },
  cell: [0, 2],
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2], [2, 3]] },
};
