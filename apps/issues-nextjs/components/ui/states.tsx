/**
 * Basic UI state components: loading / error / empty.
 * Presentational only — no data fetching logic.
 *
 * `variant`:
 * - 'page' (default): full-page feel (min-h-[40vh]) for top-level states
 * - 'inline': compact vertical padding for section-level states (comments,
 *   activity) so a sub-area never pushes a 40vh hole into the page
 */

import type { ReactNode } from 'react';

type StateVariant = 'page' | 'inline';

function containerClass(variant: StateVariant): string {
  return variant === 'inline'
    ? 'flex min-h-0 flex-col items-center justify-center gap-2 py-10 text-center'
    : 'flex min-h-[40vh] flex-col items-center justify-center gap-2 text-center';
}

interface LoadingStateProps {
  label?: string;
  variant?: StateVariant;
}

export function LoadingState({ label = 'Loading…', variant = 'page' }: LoadingStateProps) {
  return (
    <div
      className={
        variant === 'inline'
          ? 'flex min-h-0 items-center justify-center py-10 text-sm text-gray-500'
          : 'flex min-h-[40vh] items-center justify-center text-sm text-gray-500'
      }
      role="status"
      data-testid="loading-state"
    >
      {label}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
  variant?: StateVariant;
}

export function ErrorState({
  title = 'Something went wrong',
  description = 'An unexpected error occurred. Please try again.',
  retryLabel,
  onRetry,
  variant = 'page',
}: ErrorStateProps) {
  return (
    <div
      className={`${containerClass(variant)} gap-3`}
      role="alert"
      data-testid="error-state"
    >
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <p className="text-sm text-gray-500">{description}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded-md border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          {retryLabel ?? 'Retry'}
        </button>
      )}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description?: string;
  /** Optional next-step entry (e.g. a create link) for permitted users. */
  action?: ReactNode;
  variant?: StateVariant;
}

export function EmptyState({
  title,
  description,
  action,
  variant = 'page',
}: EmptyStateProps) {
  return (
    <div className={containerClass(variant)} data-testid="empty-state">
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      {description && <p className="text-sm text-gray-500">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
