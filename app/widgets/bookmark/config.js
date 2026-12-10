export default {
  type: 'bookmark',
  title: 'Bookmark',
  category: 'tools',
  icon: 'BookmarkStarFill',
  description: 'Quick-access bookmarks',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  x: 37, y: 18, size: { default: [1, 1], min: [1, 1], max: [4, 4] },
  breakpoints: {
    md: { x: 32, y: 4 },
    sm: { x: 8, y: 10 },
    xs: { x: 8, y: 102 },
    xxs: { x: 0, y: 218 },
  },
};
