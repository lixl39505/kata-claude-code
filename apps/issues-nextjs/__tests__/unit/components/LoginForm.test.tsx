/**
 * Tests for the login form (components/auth/LoginForm.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LoginForm } from '@/components/auth/LoginForm';
import {
  installFetchMock,
  jsonResponse,
  fakeCurrentUser,
} from '@/__tests__/unit/helpers/fetch-mocks';

const mockReplace = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

describe('LoginForm', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    mockReplace.mockClear();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('submits credentials to the login API and redirects to /dashboard on success', async () => {
    fetchMock.mockResolvedValue(jsonResponse(fakeCurrentUser));
    const user = userEvent.setup();

    render(<LoginForm />);

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/auth/login',
        expect.objectContaining({ method: 'POST' })
      );
    });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'alice@example.com',
      password: 'secret',
    });
    expect(mockReplace).toHaveBeenCalledWith('/dashboard');
  });

  it('shows a readable error and stays on the form on invalid credentials', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ code: 'UNAUTHENTICATED', message: 'Invalid email or password' }, 401)
    );
    const user = userEvent.setup();

    render(<LoginForm />);

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('shows a friendly message when the server is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const user = userEvent.setup();

    render(<LoginForm />);

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to reach the server. Please try again.'
    );
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('does not call the API when inputs are empty', async () => {
    const user = userEvent.setup();

    render(<LoginForm />);

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please enter your email and password.'
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('disables submission while the request is in flight', async () => {
    fetchMock.mockReturnValue(new Promise(() => {})); // never resolves
    const user = userEvent.setup();

    render(<LoginForm />);

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const submitButton = screen.getByRole('button');
    expect(submitButton).toBeDisabled();
    expect(submitButton).toHaveTextContent('Signing in…');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('never renders the submitted password as visible text', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ code: 'UNAUTHENTICATED', message: 'Invalid email or password' }, 401)
    );
    const user = userEvent.setup();

    render(<LoginForm />);

    const passwordField = screen.getByLabelText('Password') as HTMLInputElement;
    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(passwordField, 'super-secret-value');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await screen.findByRole('alert');
    // The password must never appear as displayed text anywhere on the page.
    expect(screen.queryByText(/super-secret-value/)).not.toBeInTheDocument();
    expect(screen.getByRole('alert').textContent).not.toContain('super-secret-value');
    // And the field itself stays masked.
    expect(passwordField.type).toBe('password');
  });
});
