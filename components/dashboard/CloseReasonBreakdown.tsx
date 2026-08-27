'use client';

/**
 * Close reason distribution for the dashboard.
 *
 * The three backend enum values are always shown (zero-filled when absent);
 * any unexpected reason value returned by the backend is appended as-is —
 * the component never invents or silently corrects data. Rows are not
 * clickable: the issue list API has no closeReason filter, so there is no
 * honest destination to link to.
 */

import type { CloseReason, DashboardStats } from '@/lib/api/issues';

const REASON_ORDER: CloseReason[] = ['COMPLETED', 'NOT_PLANNED', 'DUPLICATE'];

// Keyed by string, not CloseReason: unexpected backend values must fall
// through to their raw label instead of failing the lookup.
const REASON_LABELS: Record<string, string> = {
  COMPLETED: 'Completed',
  NOT_PLANNED: 'Not planned',
  DUPLICATE: 'Duplicate',
};

interface BreakdownRow {
  reason: string;
  count: number;
}

function buildRows(stats: DashboardStats['closeReasonStats']): BreakdownRow[] {
  const counts = new Map(stats.items.map((item) => [item.closeReason, item.count]));
  const known: BreakdownRow[] = REASON_ORDER.map((reason) => ({
    reason,
    count: counts.get(reason) ?? 0,
  }));
  const unknown: BreakdownRow[] = stats.items
    .filter((item) => !REASON_ORDER.includes(item.closeReason))
    .map((item) => ({ reason: String(item.closeReason), count: item.count }));
  return [...known, ...unknown];
}

function reasonLabel(reason: string): string {
  return REASON_LABELS[reason] ?? reason;
}

export function CloseReasonBreakdown({ stats }: { stats: DashboardStats['closeReasonStats'] }) {
  const rows = buildRows(stats);

  return (
    <section className="rounded-lg border border-gray-200 bg-white">
      <div className="border-b border-gray-200 px-5 py-4">
        <h2 className="text-sm font-medium text-gray-900">Close Reasons</h2>
        <p className="text-xs text-gray-500">
          {stats.total} closed {stats.total === 1 ? 'issue' : 'issues'} by reason
        </p>
      </div>
      <ul className="divide-y divide-gray-200">
        {rows.map((row) => {
          const percent = stats.total > 0 ? Math.round((row.count / stats.total) * 100) : 0;
          return (
            <li key={row.reason} className="px-5 py-3" data-testid={`close-reason-${row.reason}`}>
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-gray-700">{reasonLabel(row.reason)}</span>
                <span className="text-gray-500" data-testid={`close-reason-${row.reason}-count`}>
                  {row.count} · {percent}%
                </span>
              </div>
              <div
                className="mt-1.5 h-2 rounded bg-gray-100"
                role="presentation"
                data-testid={`close-reason-${row.reason}-bar`}
              >
                <div className="h-2 rounded bg-gray-900" style={{ width: `${percent}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
