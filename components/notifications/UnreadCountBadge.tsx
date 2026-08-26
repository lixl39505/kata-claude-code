'use client';

/**
 * Unread notification count badge for the navigation.
 * Fetches /api/notifications/unread-count when rendered (authenticated area only).
 * Degrades silently: hidden while loading, on zero count, or on failure.
 */

import { useEffect, useState } from 'react';
import { fetchUnreadCount } from '@/lib/api/notifications';

export function UnreadCountBadge() {
  const [count, setCount] = useState<number | null>(null);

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
