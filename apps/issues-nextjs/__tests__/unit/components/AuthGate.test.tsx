/**
 * Tests for the protected-route guard (components/auth/AuthGate.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { AuthGate } from '@/components/auth/AuthGate';
import {
  installFetchMock,
  jsonResponse,
  fakeCurrentUser,
} from '@/__tests__/unit/helpers/fetch-mocks';

const mockReplace = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

function renderProtected() {
  return render(
    <AuthProvider>
      <AuthGate>
        <div data-testid="protected-content">protected</div>
      </AuthGate>
    </AuthProvider>
  );
}

describe('AuthGate', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    mockReplace.mockClear();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('shows an explicit loading state while auth is being checked', () => {
    fetchMock.mockReturnValue(new Promise(() => {})); // never resolves

    renderProtected();

    expect(screen.getByRole('status')).toHaveTextContent('Checking sign-in state…');
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
  });

  it('renders children when authenticated', async () => {
    fetchMock.mockResolvedValue(jsonResponse(fakeCurrentUser));

    renderProtected();

    await waitFor(() => {
      expect(screen.getByTestId('protected-content')).toBeInTheDocument();
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('redirects to /login when unauthenticated', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ code: 'UNAUTHENTICATED', message: 'Authentication required' }, 401)
    );

    renderProtected();

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login');
    });
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
  });

  it('shows a readable error with retry when loading the user fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 'INTERNAL' }, 500));
    fetchMock.mockResolvedValueOnce(jsonResponse(fakeCurrentUser));

    renderProtected();

    const retryButton = await screen.findByRole('button', { name: 'Retry' });
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load your account');
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();

    retryButton.click();

    await waitFor(() => {
      expect(screen.getByTestId('protected-content')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not crash and shows an error state on network failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    renderProtected();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
