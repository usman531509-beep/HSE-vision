'use client';

/* Polls the notification summary for the shell, which hands it to the bell and the sidebar, so it is fetched once. */
import { useCallback, useEffect, useState } from 'react';
import { NOTIFICATIONS_API, type NotificationSummary } from '@/lib/notifications';

// Alarms pop up from this answer, so it is asked often: a live alert reaches the screen within this long of being sent.
const POLL_MS = 10_000;

export interface NotificationsState {
  /** Null until the first answer arrives. */
  summary: NotificationSummary | null;
  /** Set when the last check failed; the previous summary is kept. */
  error: string | null;
}

export function useNotifications(): NotificationsState {
  const [state, setState] = useState<NotificationsState>({ summary: null, error: null });

  const check = useCallback(async () => {
    try {
      const res = await fetch(NOTIFICATIONS_API, { cache: 'no-store' });
      if (!res.ok) throw new Error(`the server answered ${res.status}`);
      const summary = (await res.json()) as NotificationSummary;
      setState({ summary, error: null });
    } catch (err) {
      console.warn('[notifications] could not check:', err);
      setState((s) => ({ ...s, error: 'Could not check for updates. Trying again soon.' }));
    }
  }, []);

  useEffect(() => {
    void check();
    // A hidden tab skips its turn; coming back to the window checks at once.
    const timer = setInterval(() => { if (!document.hidden) void check(); }, POLL_MS);
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [check]);

  return state;
}
