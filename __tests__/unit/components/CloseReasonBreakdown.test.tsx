/**
 * Tests for the dashboard close reason breakdown
 * (components/dashboard/CloseReasonBreakdown.tsx).
 */

import { render, screen } from '@testing-library/react';
import { CloseReasonBreakdown } from '@/components/dashboard/CloseReasonBreakdown';
import type { DashboardStats } from '@/lib/api/issues';

type StatsInput = {
  items: Array<{ closeReason: string; count: number }>;
  total: number;
};

function renderBreakdown(stats: StatsInput) {
  // Cast through unknown: the component must also cope with closeReason
  // values outside the known enum, which the frontend type cannot express.
  const prop = stats as unknown as DashboardStats['closeReasonStats'];
  return render(<CloseReasonBreakdown stats={prop} />);
}

describe('CloseReasonBreakdown', () => {
  it('renders the three backend enum reasons in fixed order, zero-filling missing ones', () => {
    const { container } = renderBreakdown({
      items: [
        { closeReason: 'NOT_PLANNED', count: 1 },
        { closeReason: 'COMPLETED', count: 3 },
      ],
      total: 4,
    });

    const rows = Array.from(container.querySelectorAll('li[data-testid]')).map((el) =>
      el.getAttribute('data-testid')
    );

    expect(rows).toEqual([
      'close-reason-COMPLETED',
      'close-reason-NOT_PLANNED',
      'close-reason-DUPLICATE',
    ]);

    expect(screen.getByTestId('close-reason-COMPLETED-count')).toHaveTextContent('3 · 75%');
    expect(screen.getByTestId('close-reason-NOT_PLANNED-count')).toHaveTextContent('1 · 25%');
    expect(screen.getByTestId('close-reason-DUPLICATE-count')).toHaveTextContent('0 · 0%');
  });

  it('renders unexpected backend values as-is instead of dropping or correcting them', () => {
    renderBreakdown({
      items: [
        { closeReason: 'COMPLETED', count: 2 },
        { closeReason: 'OBSOLETE', count: 5 },
      ],
      total: 7,
    });

    // Known rows first, unknown appended after, with its raw enum as label.
    expect(screen.getByTestId('close-reason-OBSOLETE')).toHaveTextContent('OBSOLETE');
    expect(screen.getByTestId('close-reason-OBSOLETE-count')).toHaveTextContent('5 · 71%');
    expect(screen.getByTestId('close-reason-COMPLETED-count')).toHaveTextContent('2 · 29%');
  });

  it('shows counts without dividing by zero when total is 0', () => {
    renderBreakdown({ items: [], total: 0 });

    expect(screen.getByTestId('close-reason-COMPLETED-count')).toHaveTextContent('0 · 0%');
    expect(screen.getByTestId('close-reason-NOT_PLANNED-count')).toHaveTextContent('0 · 0%');
    expect(screen.getByTestId('close-reason-DUPLICATE-count')).toHaveTextContent('0 · 0%');
  });

  it('shows inconsistent backend data as returned (no silent correction)', () => {
    renderBreakdown({
      items: [{ closeReason: 'COMPLETED', count: 9 }],
      total: 4, // anomaly: items sum (9) != total (4)
    });

    expect(screen.getByTestId('close-reason-COMPLETED-count')).toHaveTextContent('9 · 225%');
  });

  it('scales progress bars with the computed percentage', () => {
    renderBreakdown({
      items: [{ closeReason: 'COMPLETED', count: 4 }],
      total: 4,
    });

    const bar = screen.getByTestId('close-reason-COMPLETED-bar').firstElementChild as HTMLElement;
    expect(bar.style.width).toBe('100%');
  });

  it('renders no links — the issue list API has no closeReason filter', () => {
    const { container } = renderBreakdown({
      items: [{ closeReason: 'COMPLETED', count: 1 }],
      total: 1,
    });

    expect(container.querySelector('a')).toBeNull();
  });
});
