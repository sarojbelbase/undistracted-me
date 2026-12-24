/**
 * The photo picker (CanvasBackgroundPicker.jsx), used by Appearance and
 * Focus Mode. It is part of those tabs, so it has no tab entry of its own.
 */

export const background = {
  photos: 'Photos',
  defaultTile: { label: 'Default', name: 'Default photo' },
  photoName: (n) => `Photo ${n}`,
  showAll: (n) => `Show all ${n}`,
  showLess: 'Show less',
  loadFailed: 'Could not load photos. Check your connection.',
  offline: 'No internet. New photos show once you are online.',
  link: {
    label: 'Image link',
    placeholder: 'https://example.com/photo.jpg',
    needsHttps: 'Start with https://',
    remove: 'Remove',
    use: 'Use this image',
    inUse: 'In use',
  },
};
