export default {
  type: 'occasions',
  title: 'Special days',
  category: 'planning',
  icon: 'BalloonFill',
  enabled: true,
  x: 16, y: 8, w: 8, h: 10,
  size: { default: [2, 2], allowed: [[1, 1], [2, 2], [2, 3]] },
  breakpoints: {
    md: { x: 0, y: 18, w: 16, h: 10 },
    sm: { x: 12, y: 44, w: 12, h: 12 },
    xs: { x: 0, y: 97, w: 8, h: 14 },
    xxs: { x: 0, y: 134, w: 8, h: 18 },
  },
};
