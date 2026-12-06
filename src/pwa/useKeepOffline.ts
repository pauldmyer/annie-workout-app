import { useEffect, useState } from 'react';
import { keepWorkoutOffline, type SavedPub } from '../offline';
import { offlineCapable } from './register';

/**
 * Opening a workout keeps it on this device (snapshot, name clips, pictures): src/offline.ts.
 * 'ready' once it will run offline (stored, and the app itself is installed for offline use);
 * 'off' where offline isn't available (development, private browsing, no service worker).
 */
export function useKeepOffline(pub: SavedPub | null | undefined): 'saving' | 'ready' | 'off' {
  const [status, setStatus] = useState<'saving' | 'ready' | 'off'>('saving');
  const id = pub?.id;
  useEffect(() => {
    if (!pub) return;
    let live = true;
    void Promise.all([keepWorkoutOffline(pub), offlineCapable()]).then(([kept, capable]) => { if (live) setStatus(kept && capable ? 'ready' : 'off'); });
    return () => { live = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return status;
}
