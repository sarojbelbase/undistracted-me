import { useSyncExternalStore } from 'react';
import { isOnline, subscribeOnline } from '../utilities/online';

/**
 * Is there internet? Changes the moment it goes or comes back, so an effect that
 * loads something takes it as a dependency and loads again on its own:
 *
 *   const online = useOnline();
 *   useEffect(() => { if (online) load(); }, [online, load]);
 */
export const useOnline = () => useSyncExternalStore(subscribeOnline, isOnline);
