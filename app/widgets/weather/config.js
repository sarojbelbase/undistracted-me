export default {
  type: 'weather',
  title: 'Weather',
  category: 'info',
  icon: 'CloudSunFill',
  description: 'Local weather & forecast',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2]] },
};
