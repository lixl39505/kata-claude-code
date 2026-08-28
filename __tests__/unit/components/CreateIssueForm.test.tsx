/**
 * Tests for the create issue form (components/issues/CreateIssueForm.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { CreateIssueForm } from '@/components/issues/CreateIssueForm';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

const pushMock = jest.fn();


// Auth context mock: role is switchable per test via mockAuthRole
let mockAuthRole: 'ADMIN' | 'MEMBER' | 'VIEWER' = 'MEMBER';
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
  usePathname: () => '/issues/new',
  useRouter: () => ({ replace: jest.fn(), push: pushMock }),
  useSearchParams: () => new URLSearchParams(''),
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

function makeProject() {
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

function makeCreatedIssue() {
  return {
    id: 'issue-1',
    projectId: 'project-1',
    title: 'First issue',
    description: null,
    status: 'OPEN',
    closeReason: null,
    createdById: 'user-1',
    assigneeId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('CreateIssueForm', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    pushMock.mockClear();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('creates an issue and navigates to its detail page on success', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/projects') return Promise.resolve(jsonResponse([makeProject()]));
      return Promise.resolve(jsonResponse(makeCreatedIssue(), 201));
    });

    render(<CreateIssueForm initialProjectId="project-1" />);

    await user.type(screen.getByLabelText('Title'), 'First issue');
    await user.click(screen.getByTestId('submit-create-issue'));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith('/issues/issue-1?projectId=project-1');
    });

    const [path, init] = fetchMock.mock.calls.find(([p]) => p === '/api/projects/project-1/issues') as [
      string,
      RequestInit
    ];
    expect(path).toBe('/api/projects/project-1/issues');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(
      JSON.stringify({ title: 'First issue', description: '', priority: 'MEDIUM' })
    );
  });

  it('defaults the priority to Medium and submits the chosen level as the enum value', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/projects') return Promise.resolve(jsonResponse([makeProject()]));
      return Promise.resolve(jsonResponse(makeCreatedIssue(), 201));
    });

    render(<CreateIssueForm initialProjectId="project-1" />);

    // Default is Medium
    expect(screen.getByLabelText('Priority')).toHaveValue('MEDIUM');

    await user.type(screen.getByLabelText('Title'), 'Urgent thing');
    await user.selectOptions(screen.getByLabelText('Priority'), 'URGENT');
    await user.click(screen.getByTestId('submit-create-issue'));

    const [, init] = fetchMock.mock.calls.find(([p]) => p === '/api/projects/project-1/issues') as [
      string,
      RequestInit
    ];
    expect(JSON.parse(init.body as string)).toEqual({
      title: 'Urgent thing',
      description: '',
      priority: 'URGENT',
    });
  });

  it('requires selecting a project when none is inherited', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/projects') return Promise.resolve(jsonResponse([makeProject()]));
      return Promise.resolve(jsonResponse({}));
    });

    render(<CreateIssueForm />);

    await user.type(screen.getByLabelText('Title'), 'First issue');
    await user.click(screen.getByTestId('submit-create-issue'));

    // Field-level error next to the select (not a form-level error)
    expect(await screen.findByTestId('form-field-projectId')).toHaveTextContent('Please select a project.');
    expect(fetchMock).not.toHaveBeenCalledWith('/api/projects/project-1/issues', expect.anything());
  });

  it('selects a project from the dropdown when creating without an inherited project', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/projects') return Promise.resolve(jsonResponse([makeProject()]));
      return Promise.resolve(jsonResponse(makeCreatedIssue(), 201));
    });

    render(<CreateIssueForm />);

    // Wait until the async project options are loaded
    await screen.findByText('ONE — Project One');
    await user.selectOptions(screen.getByLabelText('Project'), 'project-1');
    await user.type(screen.getByLabelText('Title'), 'First issue');
    await user.click(screen.getByTestId('submit-create-issue'));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith('/issues/issue-1?projectId=project-1');
    });
  });

  it('shows a field error for an empty title without calling the API', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/projects') return Promise.resolve(jsonResponse([makeProject()]));
      return Promise.resolve(jsonResponse({}));
    });

    render(<CreateIssueForm initialProjectId="project-1" />);

    await user.click(screen.getByTestId('submit-create-issue'));

    expect(await screen.findByText('Title is required')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/projects/project-1/issues', expect.anything());
  });

  it('shows a friendly error when the user is not a project member', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/projects') return Promise.resolve(jsonResponse([makeProject()]));
      return Promise.resolve(
        jsonResponse({ code: 'FORBIDDEN', message: 'You do not have access to this project' }, 403)
      );
    });

    render(<CreateIssueForm initialProjectId="project-1" />);

    await user.type(screen.getByLabelText('Title'), 'First issue');
    await user.click(screen.getByTestId('submit-create-issue'));

    expect(await screen.findByTestId('form-error')).toHaveTextContent(
      'You can only create issues in projects you are a member of.'
    );
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('disables the submit button while the request is in flight', async () => {
    const user = userEvent.setup();
    let resolveFetch: (value: Response) => void = () => {};
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/projects') return Promise.resolve(jsonResponse([makeProject()]));
      return new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      });
    });

    render(<CreateIssueForm initialProjectId="project-1" />);

    await user.type(screen.getByLabelText('Title'), 'First issue');
    await user.click(screen.getByTestId('submit-create-issue'));

    const submit = screen.getByTestId('submit-create-issue');
    expect(submit).toBeDisabled();
    expect(submit).toHaveTextContent('Creating…');

    resolveFetch(jsonResponse(makeCreatedIssue(), 201));
    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith('/issues/issue-1?projectId=project-1');
    });
  });
});
