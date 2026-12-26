/** Sign in to Google from a settings tab, and what to say when that fails. */
import { useCallback, useEffect } from 'react';
import { useOnline } from '../../hooks/useOnline';
import { useGoogleAccountStore } from '../../store/useGoogleAccountStore';
import { isOnline, tryAgain } from '../../utilities/online';
import { askDataConsent } from '../../utilities/dataConsent';
import { accounts } from './copy/accounts';

const { signInError } = accounts.text;

/** The words for a sign-in error code, or null when there is none. */
export const signInWords = (code) => (code ? signInError[code] ?? signInError.other : null);

/** False when there is no internet, also after asking once more. */
export const readyToSignIn = async () => isOnline() || tryAgain();

/**
 * @returns {{ connected: boolean, connecting: boolean, error: string | null, signIn: () => void }}
 *   `error` is a sentence. One about the connection goes away when it is back.
 */
export function useGoogleSignIn() {
  const online = useOnline();
  const connected = useGoogleAccountStore((s) => s.connected);
  const connecting = useGoogleAccountStore((s) => s.connecting);
  const code = useGoogleAccountStore((s) => s.error);
  const clearError = useGoogleAccountStore((s) => s.clearError);
  const connect = useGoogleAccountStore((s) => s.connect);

  useEffect(() => {
    if (online && code === 'offline') clearError();
  }, [online, code, clearError]);

  const signIn = useCallback(async () => {
    const consent = askDataConsent('authenticationInfo'); // while the click is fresh
    if (consent !== true && !(await consent)) return;
    await readyToSignIn();
    connect(); // opens no window while offline: the error is set instead
  }, [connect]);

  return { connected, connecting, error: signInWords(code), signIn };
}
