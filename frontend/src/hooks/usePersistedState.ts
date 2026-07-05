'use client';

import { useState, useEffect } from 'react';

export function usePersistedState<T>(key: string, initialValue: T) {
  const [state, setState] = useState<T>(initialValue);
  const [hydrated, setHydrated] = useState(false);

  // After mount, read from sessionStorage (avoids SSR/client mismatch)
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(key);
      if (stored !== null) {
        setState(JSON.parse(stored) as T);
      }
    } catch {
      // ignore parse errors
    }
    setHydrated(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Persist to sessionStorage on change (skip before hydration to avoid write-on-read)
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (state === null || state === undefined) {
        sessionStorage.removeItem(key);
      } else {
        sessionStorage.setItem(key, JSON.stringify(state));
      }
    } catch {
      // sessionStorage quota exceeded — silently ignore
    }
  }, [key, state, hydrated]);

  return [state, setState] as const;
}
