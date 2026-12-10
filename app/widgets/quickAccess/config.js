export default {
  type: 'quickAccess',
  title: 'Quick Access',
  category: 'tools',
  icon: 'Grid3x3GapFill',
  description: 'Top visited sites dock',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: false, limitations: ['Requires chrome.topSites API'] },
    phone: { supported: false, limitations: ['Requires browser topSites API'] },
  },
  x: 24, y: 16, size: { default: [3, 1], min: [1, 1], max: [4, 4] },
  breakpoints: {
    md: { x: 32, y: 0 },
    sm: { x: 8, y: 10 },
    xs: { x: 0, y: 22 },
    xxs: { x: 0, y: 56 },
  },
};
