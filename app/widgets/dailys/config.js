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
  x: 24, y: 8, size: { default: [3, 2], min: [1, 1], max: [4, 3] },
  breakpoints: {
    md: { x: 16, y: 20 },
    sm: { x: 12, y: 56 },
    xs: { x: 8, y: 72 },
    xxs: { x: 0, y: 120 },
  },
};
