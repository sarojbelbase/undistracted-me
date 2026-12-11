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
  cell: [9, 2],
  size: { default: [3, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2], [3, 3]] },
};
