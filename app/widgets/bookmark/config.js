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
  cell: [11, 0],
  size: { default: [1, 1], allowed: [[1, 1], [2, 1], [2, 2]] },
};
