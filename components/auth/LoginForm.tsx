'use client';

/**
 * Minimal login form backed by POST /api/auth/login.
 * On success the app redirects to the default home (/dashboard).
 */

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { loginUser } from '@/lib/api/auth';
import { friendlyApiError } from '@/lib/ui/errors';
import { FormError, FormField } from '@/components/ui/form';

const DEFAULT_ERROR = 'Sign-in failed. Please try again.';

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await loginUser({ email: email.trim(), password });
      router.replace('/dashboard');
    } catch (err) {
      // A failed login is a wrong-credentials 401, not session expiry —
      // override the base UNAUTHENTICATED copy here.
      setError(
        friendlyApiError(err, DEFAULT_ERROR, {
          UNAUTHENTICATED: 'Invalid email or password.',
          VALIDATION_ERROR: 'Please enter a valid email and password.',
        })
      );
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-sm space-y-4 rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
      noValidate
    >
      <h1 className="text-xl font-semibold text-gray-900">Sign in</h1>

      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <FormField
        id="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <FormError error={error} />

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
