'use client';

/**
 * Unread notification count badge for the navigation.
 * Fetches /api/notifications/unread-count when rendered (authenticated area only).
 * Re-fetches the real count whenever read state changes elsewhere in the app
 * (see unread-sync). Degrades silently: hidden while loading, on zero count,
 * or on failure.
 */

import { useCallback, useEffect, useState } from 'react';
import { fetchUnreadCount } from '@/lib/api/notifications';
import { UNREAD_SYNC_EVENT } from './unread-sync';

export function UnreadCountBadge() {
  const [count, setCount] = useState<number | null>(null);

  const refresh = useCallback(() => {
    fetchUnreadCount()
      .then((value) => {
        setCount(value);
      })
      .catch(() => {
        // Silent degradation — keep the last known count.
      });
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetchUnreadCount()
      .then((value) => {
        if (!cancelled) setCount(value);
      })
      .catch(() => {
        // Silent degradation — the badge simply stays hidden.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    window.addEventListener(UNREAD_SYNC_EVENT, refresh);
    return () => {
      window.removeEventListener(UNREAD_SYNC_EVENT, refresh);
    };
  }, [refresh]);

  if (count === null || count <= 0) {
    return null;
  }

  return (
    <span
      className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-red-500 px-1.5 py-0.5 text-xs font-semibold leading-none text-white"
      aria-label={`${count} unread notifications`}
      data-testid="unread-count-badge"
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
