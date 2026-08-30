'use client';

/**
 * Application shell for authenticated pages:
 * top header (brand + main nav + current user + sign out) and a content slot.
 * The header wraps instead of overflowing on narrow viewports.
 */

import { useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthProvider';
import { ROLE_LABELS } from '@/lib/ui/permissions';
import { MainNav } from './MainNav';

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-gray-700 bg-gray-900 text-white">
        <div className="mx-auto flex min-h-14 w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2">
          <span className="text-base font-semibold tracking-tight">Issue Tracker</span>
          <MainNav />
          <div className="ml-auto flex items-center gap-3" data-testid="current-user">
            <span className="hidden text-right text-xs leading-tight sm:block">
              <span className="block text-sm font-medium" data-testid="current-user-name">
                {user?.name}
              </span>
              <span className="block text-gray-400" data-testid="current-user-email">
                {user?.email} · {user ? ROLE_LABELS[user.role] : ''}
              </span>
            </span>
            <span
              className="rounded bg-gray-700 px-1.5 py-0.5 text-xs font-medium text-gray-200"
              data-testid="current-user-role"
            >
              {user ? ROLE_LABELS[user.role] : ''}
            </span>
            <Link
              href="/profile"
              className="rounded-md border border-gray-600 px-3 py-1.5 text-sm font-medium text-gray-200 hover:bg-gray-700"
              data-testid="profile-link"
            >
              Profile
            </Link>
            <button
              type="button"
              onClick={() => {
                void handleSignOut();
              }}
              disabled={signingOut}
              className="rounded-md border border-gray-600 px-3 py-1.5 text-sm font-medium text-gray-200 hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
