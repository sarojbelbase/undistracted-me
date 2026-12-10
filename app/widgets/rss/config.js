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
  x: 0, y: 8, size: { default: [2, 2], min: [1, 1], max: [6, 6] },
  breakpoints: {
    md: { x: 0, y: 38 },
    sm: { x: 0, y: 66 },
    xs: { x: 0, y: 72 },
    xxs: { x: 0, y: 152 },
  },
};
