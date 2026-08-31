'use client';

/**
 * Client-side auth context.
 *
 * State machine: loading -> authenticated | unauthenticated | error
 * All user data comes from the Auth API (/api/auth/me) — never hardcoded.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { fetchCurrentUser, logoutUser } from '@/lib/api/auth';
import type { CurrentUser } from '@/lib/api/auth';
import { ApiClientError } from '@/lib/api/client';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

export interface AuthState {
  status: AuthStatus;
  user: CurrentUser | null;
  /** Re-run the current-user lookup (used by error retry). */
  refresh: () => void;
  /** Call logout API and switch to the unauthenticated state. */
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    setStatus('loading');

    fetchCurrentUser()
      .then((currentUser) => {
        if (!mounted.current) return;
        setUser(currentUser);
        setStatus('authenticated');
      })
      .catch((error) => {
        if (!mounted.current) return;
        setUser(null);
        if (error instanceof ApiClientError && error.code === 'UNAUTHENTICATED') {
          setStatus('unauthenticated');
        } else {
          setStatus('error');
        }
      });
  }, [attempt]);

  // Session expiry mid-session: apiFetch dispatches this event on a 401 from
  // any non-auth endpoint; flip the whole app to the signed-out state so
  // AuthGate redirects to /login (unified UNAUTHENTICATED handling).
  useEffect(() => {
    function handleSessionExpired() {
      if (!mounted.current) return;
      setUser(null);
      setStatus((prev) => (prev === 'authenticated' ? 'unauthenticated' : prev));
    }
    window.addEventListener('auth:session-expired', handleSessionExpired);
    return () => {
      window.removeEventListener('auth:session-expired', handleSessionExpired);
    };
  }, []);

  const refresh = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logoutUser();
    } catch {
      // The logout API is safe for signed-out users too. Even if it fails,
      // always end up in the local signed-out state.
    }
    setUser(null);
    setStatus('unauthenticated');
  }, []);

  const value = useMemo<AuthState>(
    () => ({ status, user, refresh, signOut }),
    [status, user, refresh, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
