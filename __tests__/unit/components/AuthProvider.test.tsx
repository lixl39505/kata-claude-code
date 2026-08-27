/**
 * Tests for the auth context (components/auth/AuthProvider.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from '@/components/auth/AuthProvider';
import {
  installFetchMock,
  jsonResponse,
  fakeCurrentUser,
} from '@/__tests__/unit/helpers/fetch-mocks';

function AuthStateProbe() {
  const { status, user } = useAuth();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="user-name">{user?.name ?? 'none'}</span>
    </div>
  );
}

function renderWithProvider() {
  return render(
    <AuthProvider>
      <AuthStateProbe />
    </AuthProvider>
  );
}

describe('AuthProvider', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('starts in loading state', () => {
    fetchMock.mockReturnValue(new Promise(() => {})); // never resolves

    renderWithProvider();

    expect(screen.getByTestId('status').textContent).toBe('loading');
  });

  it('becomes authenticated with the current user on success', async () => {
    fetchMock.mockResolvedValue(jsonResponse(fakeCurrentUser));

    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('authenticated');
    });
    expect(screen.getByTestId('user-name').textContent).toBe('Alice');
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/me', expect.anything());
  });

  it('becomes unauthenticated when the API returns 401', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ code: 'UNAUTHENTICATED', message: 'Authentication required' }, 401)
    );

    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('unauthenticated');
    });
    expect(screen.getByTestId('user-name').textContent).toBe('none');
  });

  it('becomes error when loading the current user fails unexpectedly', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: 'INTERNAL' }, 500));

    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('error');
    });
    expect(screen.getByTestId('user-name').textContent).toBe('none');
  });

  it('treats a network failure as an error state, not a crash', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('error');
    });
  });

  it('re-fetches the current user on refresh', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: 'INTERNAL' }, 500)
    );
    fetchMock.mockResolvedValueOnce(jsonResponse(fakeCurrentUser));

    function RefreshProbe() {
      const { status, refresh } = useAuth();
      return (
        <div>
          <span data-testid="status">{status}</span>
          <button type="button" onClick={refresh}>
            retry
          </button>
        </div>
      );
    }

    render(
      <AuthProvider>
        <RefreshProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('error');
    });

    screen.getByRole('button', { name: 'retry' }).click();

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('authenticated');
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('signs out via the logout API and clears the user', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(fakeCurrentUser));
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true }));

    function SignOutProbe() {
      const { status, user, signOut } = useAuth();
      return (
        <div>
          <span data-testid="status">{status}</span>
          <span data-testid="user-name">{user?.name ?? 'none'}</span>
          <button
            type="button"
            onClick={() => {
              void signOut();
            }}
          >
            sign out
          </button>
        </div>
      );
    }

    render(
      <AuthProvider>
        <SignOutProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('authenticated');
    });

    screen.getByRole('button', { name: 'sign out' }).click();

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('unauthenticated');
    });
    expect(screen.getByTestId('user-name').textContent).toBe('none');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/auth/logout', expect.anything());
  });

  it('flips to unauthenticated when the session expires mid-session', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(fakeCurrentUser));

    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('authenticated');
    });

    // apiFetch dispatches this window event on a 401 from any non-auth endpoint
    window.dispatchEvent(new CustomEvent('auth:session-expired'));

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('unauthenticated');
    });
    expect(screen.getByTestId('user-name').textContent).toBe('none');
  });

  it('still ends up unauthenticated when the logout API fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(fakeCurrentUser));
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: 'INTERNAL' }, 500)
    );

    function SignOutProbe() {
      const { status, signOut } = useAuth();
      return (
        <div>
          <span data-testid="status">{status}</span>
          <button
            type="button"
            onClick={() => {
              void signOut();
            }}
          >
            sign out
          </button>
        </div>
      );
    }

    render(
      <AuthProvider>
        <SignOutProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('authenticated');
    });

    screen.getByRole('button', { name: 'sign out' }).click();

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('unauthenticated');
    });
  });
});