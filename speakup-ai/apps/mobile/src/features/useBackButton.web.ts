import { useEffect } from 'react';

/** Browsers have no back button to intercept, but they can ask before a tab with a recording is closed. */
export function useBackButton(_onBack: () => void): void {
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
}
