'use client';

/**
 * Route guard for protected pages.
 *
 * - loading: render an explicit loading state
 * - unauthenticated: redirect to /login
 * - error: render a readable error with retry
 * - authenticated: render children
 */

import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from './AuthProvider';
import { LoadingState, ErrorState } from '@/components/ui/states';

export function AuthGate({ children }: { children: ReactNode }) {
  const { status, refresh } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/login');
    }
  }, [status, router]);

  if (status === 'loading') {
    return <LoadingState label="Checking sign-in state…" />;
  }

  if (status === 'unauthenticated') {
    // Redirect is in flight; keep a stable loading view to avoid flashing content.
    return <LoadingState label="Redirecting to sign in…" />;
  }

  if (status === 'error') {
    return (
      <ErrorState
        title="Could not load your account"
        description="We had trouble loading your sign-in state. Please try again."
        onRetry={refresh}
      />
    );
  }

  return <>{children}</>;
}
