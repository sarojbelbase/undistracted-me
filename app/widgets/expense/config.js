import { ExpenseSettings } from './Settings';
export default {
  type: 'expense',
  title: 'Expense Tracker',
  category: 'tools',
  icon: 'WalletFill',
  description: 'Track daily expenses with summaries',
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  x: 8, y: 18, size: { default: [2, 2], min: [1, 1], max: [4, 4] },
  breakpoints: {
    md: { x: 28, y: 28 },
    sm: { x: 16, y: 44 },
    xs: { x: 0, y: 88 },
    xxs: { x: 0, y: 200 },
  },
  settingsComponent: ExpenseSettings,
};
