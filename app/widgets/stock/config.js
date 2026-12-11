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
  cell: [7, 0],
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2]] },
};
