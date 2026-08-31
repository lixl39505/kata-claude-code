/**
 * Tests for the create project form (components/projects/CreateProjectForm.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { CreateProjectForm } from '@/components/projects/CreateProjectForm';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

const pushMock = jest.fn();


// Auth context mock: role is switchable per test via mockAuthRole
let mockAuthRole: 'ADMIN' | 'MEMBER' | 'VIEWER' = 'ADMIN';
jest.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'authenticated',
    user: {
      id: 'user-1',
      email: 'current@example.com',
      name: 'Current User',
      role: mockAuthRole,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    refresh: jest.fn(),
    signOut: jest.fn(),
  }),
}));

jest.mock('next/navigation', () => ({
  usePathname: () => '/projects/new',
  useRouter: () => ({ replace: jest.fn(), push: pushMock }),
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

function makeCreatedProject() {
  return {
    id: 'project-1',
    ownerId: 'user-1',
    name: 'Project One',
    key: 'ONE',
    description: null,
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

async function fillForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Name'), 'Project One');
  await user.type(screen.getByLabelText('Key'), 'one');
}

describe('CreateProjectForm', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    pushMock.mockClear();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('creates a project and navigates to its detail page on success', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(makeCreatedProject(), 201));

    render(<CreateProjectForm />);

    await fillForm(user);
    await user.click(screen.getByTestId('submit-create-project'));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith('/projects/project-1');
    });

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe('/api/projects');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ name: 'Project One', key: 'one', description: '' }));
  });

  it('shows field errors for invalid input without calling the API', async () => {
    const user = userEvent.setup();

    render(<CreateProjectForm />);

    await user.click(screen.getByTestId('submit-create-project'));

    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText('Key must be at least 2 characters')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a friendly error when the key already exists (CONFLICT)', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      jsonResponse({ code: 'CONFLICT', message: 'A project with this key already exists' }, 409)
    );

    render(<CreateProjectForm />);

    await fillForm(user);
    await user.click(screen.getByTestId('submit-create-project'));

    expect(await screen.findByTestId('form-error')).toHaveTextContent(
      'A project with this key already exists.'
    );
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('shows a friendly error on API validation failure', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      jsonResponse({ code: 'VALIDATION_ERROR', message: 'Invalid input' }, 400)
    );

    render(<CreateProjectForm />);

    await fillForm(user);
    await user.click(screen.getByTestId('submit-create-project'));

    expect(await screen.findByTestId('form-error')).toHaveTextContent(
      'Please check your input and try again.'
    );
  });

  it('disables the submit button while the request is in flight', async () => {
    const user = userEvent.setup();
    let resolveFetch: (value: Response) => void = () => {};
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        })
    );

    render(<CreateProjectForm />);

    await fillForm(user);
    await user.click(screen.getByTestId('submit-create-project'));

    const submit = screen.getByTestId('submit-create-project');
    expect(submit).toBeDisabled();
    expect(submit).toHaveTextContent('Creating…');

    resolveFetch(jsonResponse(makeCreatedProject(), 201));
    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith('/projects/project-1');
    });
  });
});
