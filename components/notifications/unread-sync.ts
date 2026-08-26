/**
 * Lightweight unread-count sync between the notifications page and the
 * navigation badge — no global state framework needed.
 *
 * Any component that successfully changes read state dispatches the window
 * event; UnreadCountBadge listens and re-fetches the real count from the
 * backend. Failures never dispatch, so the badge never under-counts.
 */

export const UNREAD_SYNC_EVENT = 'notifications:unread-changed';

export function notifyUnreadChanged(): void {
  window.dispatchEvent(new Event(UNREAD_SYNC_EVENT));
}
