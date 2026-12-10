'use client';

import { useEffect, useState } from 'react';

/** The current time, refreshed every `tickMs`. Views that show elapsed or local time read it instead of calling Date.now() in render. */
export function useNow(tickMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(timer);
  }, [tickMs]);
  return now;
}
