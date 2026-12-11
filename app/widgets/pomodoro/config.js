import { PomodoroSettings } from './Settings';
export default {
  type: 'pomodoro',
  title: 'Pomodoro',
  category: 'planning',
  icon: 'StopwatchFill',
  description: 'Focus timer with breaks and rain sounds',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  cell: [4, 4],
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2]] },
  settingsComponent: PomodoroSettings,
};
