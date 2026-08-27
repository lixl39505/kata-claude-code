'use client';

/**
 * Protected layout for all authenticated pages.
 * AuthProvider owns the auth state; AuthGate redirects to /login when needed.
 */

import type { ReactNode } from 'react';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { AuthGate } from '@/components/auth/AuthGate';
import { AppShell } from '@/components/layout/AppShell';
import { FeedbackProvider } from '@/components/ui/feedback';

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return (
    <FeedbackProvider>
      <AuthProvider>
        <AuthGate>
          <AppShell>{children}</AppShell>
        </AuthGate>
      </AuthProvider>
    </FeedbackProvider>
  );
}
