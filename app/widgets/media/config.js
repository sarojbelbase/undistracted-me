export default {
  type: 'media',
  title: 'Media',
  category: 'tools',
  icon: 'MediaIcon',
  description: 'Spotify & browser media controls',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: 'partial', limitations: ['Tab media detection unavailable on web'] },
    phone: { supported: 'partial', limitations: ['Tab media detection not available on mobile'] },
  },
  x: 8, y: 8, size: { default: [2, 2], min: [1, 1], max: [4, 4] },
  breakpoints: {
    md: { x: 16, y: 28 },
    sm: { x: 16, y: 32 },
    xs: { x: 8, y: 121 },
    xxs: { x: 0, y: 184 },
  },
};
