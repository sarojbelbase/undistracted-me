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
  cell: [2, 4],
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2]] },
  settingsComponent: ExpenseSettings,
};
