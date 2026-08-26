'use client';

/**
 * Application shell for authenticated pages:
 * top header (brand + main nav + current user + sign out) and a content slot.
 */

import type { ReactNode } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { MainNav } from './MainNav';

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-gray-700 bg-gray-900 text-white">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-6 px-4">
          <span className="text-base font-semibold tracking-tight">Issue Tracker</span>
          <MainNav />
          <div className="ml-auto flex items-center gap-3" data-testid="current-user">
            <span className="hidden text-right text-xs leading-tight sm:block">
              <span className="block text-sm font-medium" data-testid="current-user-name">
                {user?.name}
              </span>
              <span className="block text-gray-400" data-testid="current-user-email">
                {user?.email}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                void signOut();
              }}
              className="rounded-md border border-gray-600 px-3 py-1.5 text-sm font-medium text-gray-200 hover:bg-gray-700"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
