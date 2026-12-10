export default {
  type: 'stock',
  title: 'Stock',
  category: 'info',
  icon: 'GraphUpArrow',
  description: 'NEPSE & international stock watchlist',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  x: 26, y: 0, size: { default: [2, 2], min: [1, 1], max: [6, 6] },
  breakpoints: {
    md: { x: 28, y: 28 },
    sm: { x: 12, y: 44 },
    xs: { x: 8, y: 88 },
    xxs: { x: 0, y: 200 },
  },
};
