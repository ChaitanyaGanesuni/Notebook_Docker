import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';

const TAG = 'speaking';

/** Keeps the screen on while speaking. Browsers may refuse, for example in a background tab, and that is fine. */
export function useScreenOn(): void {
  useEffect(() => {
    const on = activateKeepAwakeAsync(TAG).then(() => true, () => false);
    return () => void on.then((active) => (active ? deactivateKeepAwake(TAG) : undefined)).catch(() => undefined);
  }, []);
}
