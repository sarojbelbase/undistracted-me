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
  x: 16, y: 18, size: { default: [2, 2], min: [1, 1], max: [4, 4] },
  breakpoints: {
    md: { x: 8, y: 28 },
    sm: { x: 8, y: 32 },
    xs: { x: 0, y: 83 },
    xxs: { x: 0, y: 166 },
  },
  settingsComponent: PomodoroSettings,
};
