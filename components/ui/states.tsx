/**
 * Basic UI state components: loading / error / empty.
 * Presentational only — no data fetching logic.
 */

interface LoadingStateProps {
  label?: string;
}

export function LoadingState({ label = 'Loading…' }: LoadingStateProps) {
  return (
    <div
      className="flex min-h-[40vh] items-center justify-center text-sm text-gray-500"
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
}

export function ErrorState({
  title = 'Something went wrong',
  description = 'An unexpected error occurred. Please try again.',
  retryLabel,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center"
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
}

export function EmptyState({ title, description }: EmptyStateProps) {
  return (
    <div
      className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-center"
      data-testid="empty-state"
    >
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      {description && <p className="text-sm text-gray-500">{description}</p>}
    </div>
  );
}
