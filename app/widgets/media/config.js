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
  cell: [2, 2],
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2]] },
};
