import { snackbar } from '../components/ui/Snackbar';
import { accounts } from '../components/settings/copy/accounts';
import { useUIStore } from '../store/useUIStore';
import { useSyncStore } from './useSyncStore';
import { isSyncProblem } from './useSyncLine';

/** The problem the user was told about, so every new tab does not repeat it. */
const TOLD_KEY = 'um_sync_told';

function tell({ state }) {
  if (state === 'idle') localStorage.removeItem(TOLD_KEY);
  if (!isSyncProblem(state) || localStorage.getItem(TOLD_KEY) === state) return;
  localStorage.setItem(TOLD_KEY, state);
  snackbar(accounts.text.sync[state], {
    action: accounts.text.openSync,
    onAction: () => useUIStore.getState().openSettingsDialog('profiles'),
  });
}

/** Say it once when sync stops until the user does something. */
export const tellProblems = () => useSyncStore.subscribe(tell);
