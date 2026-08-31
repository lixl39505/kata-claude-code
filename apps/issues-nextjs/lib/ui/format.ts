/**
 * Shared UI formatting helpers — the single place for display formatting so
 * components never re-implement the same logic.
 */

/**
 * Format an ISO timestamp for display. Uses the browser locale, so the same
 * absolute time stays accurate for every user.
 */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleString();
}
