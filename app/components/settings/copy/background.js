/**
 * The photo picker (CanvasBackgroundPicker.jsx), used by Appearance and
 * Focus Mode. It is part of those tabs, so it has no tab entry of its own.
 */

export const background = {
  inUse: 'In use',
  pick: 'Use this photo',
  removePhoto: 'Remove photo',
  defaultTile: { label: 'Default', aria: 'Use the default background' },
  loadFailed: 'Could not load photos. Check your connection.',
  loadFailedOther: 'Could not load photos. Try again.',
  link: {
    label: 'Image link',
    placeholder: 'https://example.com/photo.jpg',
    check: 'Check',
    maybeNotImage: 'This may not be an image. Check it first.',
    needsHttps: 'Start with https://',
    empty: 'Enter a link that starts with https://',
    loadFailed: 'Could not load this image. You can still use it.',
    previewAlt: 'Preview',
    remove: 'Remove',
    use: 'Use this image',
  },
};
