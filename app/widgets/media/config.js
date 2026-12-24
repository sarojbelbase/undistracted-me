export default {
  type: 'media',
  title: 'Now playing',
  category: 'tools',
  icon: 'MediaIcon',
  enabled: true,
  outside: 'part',
  x: 8, y: 8, w: 8, h: 10,
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2]] },
  breakpoints: {
    md: { x: 16, y: 28, w: 12, h: 10 },
    sm: { x: 16, y: 32, w: 8, h: 12 },
    xs: { x: 8, y: 121, w: 8, h: 14 },
    xxs: { x: 0, y: 184, w: 8, h: 18 },
  },
};
