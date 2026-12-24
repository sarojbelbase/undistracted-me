/** Two new tabs that nobody has, for people who have only one: see MiniTab. */
const cell = (id, icon, x, y, w, h) => ({ id, icon, x, y, w, h });

export const EXAMPLES = [
  {
    id: 'personal',
    icon: 'lotus',
    color: 'Rose',
    look: { isDark: false, accent: 'Rose', cardStyle: 'paper', canvasBg: { type: 'solid' } },
    map: [
      cell('clock', 'ClockFill', 0, 0, 16, 10),
      cell('weather', 'CloudSunFill', 16, 0, 14, 10),
      cell('media', 'MediaIcon', 30, 0, 18, 10),
      cell('notes', 'StickyFill', 0, 10, 22, 18),
      cell('occasions', 'BalloonFill', 22, 10, 12, 18),
      cell('quote', 'ChatLeftQuoteFill', 34, 10, 14, 18),
    ],
  },
  {
    id: 'work',
    icon: 'briefcase',
    color: 'Blueberry',
    look: { isDark: true, accent: 'Blueberry', cardStyle: 'glass', canvasBg: { type: 'solid' } },
    map: [
      cell('calendar', 'Calendar3', 0, 0, 18, 18),
      cell('tasks', 'CheckCircleFill', 18, 0, 14, 28),
      cell('clock', 'ClockFill', 32, 0, 16, 10),
      cell('stock', 'GraphUpArrow', 32, 10, 16, 18),
      cell('events', 'CalendarEventFill', 0, 18, 18, 10),
    ],
  },
];
