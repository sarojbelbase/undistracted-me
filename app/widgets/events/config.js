export default {
  type: 'events',
  title: 'Upcoming Events',
  category: 'planning',
  icon: 'CalendarEventFill',
  description: "Today's events from your calendar",
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: 'partial', limitations: ['Google Calendar auto-sync unavailable'] },
    phone: { supported: 'partial', limitations: ['Google Calendar auto-sync unavailable'] },
  },
  x: 34, y: 8, size: { default: [4, 2], min: [1, 1], max: [6, 6] },
  breakpoints: {
    md: { x: 0, y: 8 },
    sm: { x: 0, y: 20 },
    xs: { x: 0, y: 28 },
    xxs: { x: 0, y: 64 },
  },
};
