export default {
  type: 'dailys',
  title: 'Dailys',
  category: 'info',
  icon: 'ChatLeftQuoteFill',
  description: 'Daily quote or interesting fact',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  cell: [6, 2],
  size: { default: [3, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2]] },
};
