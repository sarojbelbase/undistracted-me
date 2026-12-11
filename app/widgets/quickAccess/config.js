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
  cell: [6, 4],
  size: { default: [3, 1], allowed: [[1, 1], [2, 1], [3, 1], [3, 2]] },
};
