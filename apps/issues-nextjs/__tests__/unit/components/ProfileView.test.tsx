/**
 * Tests for the profile page body: the five sections, the mention filtering
 * (notifications data source) and the self-service password form.
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProfileView } from '@/components/profile/ProfileView';
import { FeedbackProvider } from '@/components/ui/feedback';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

// Stable identity across renders (the real provider keeps user stable too —
// components depend on it in effect dependency arrays)
const currentUser = {
  id: 'user-1',
  email: 'current@example.com',
  name: 'Current User',
  role: 'MEMBER' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};
jest.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'authenticated',
    user: currentUser,
    refresh: jest.fn(),
    signOut: jest.fn(),
  }),
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({
    children,
    ...props
  }: { children: React.ReactNode } & Record<string, unknown>) => (
    <a {...props}>{children}</a>
  ),
}));

function makeIssue(overrides: Record<string, unknown> = {}) {
  return {
    id: 'issue-1',
    projectId: 'project-1',
    title: 'Assigned issue',
    description: null,
    status: 'OPEN',
    closeReason: null,
    priority: 'HIGH',
    createdById: 'user-2',
    assigneeId: 'user-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

function makeNotification(overrides: Record<string, unknown> = {}) {
  return {
    id: 'n-1',
    userId: 'user-1',
    type: 'MENTION',
    issueId: 'issue-1',
    commentId: 'comment-1',
    projectId: 'project-1',
    isRead: false,
    createdAt: '2026-01-03T00:00:00.000Z',
    issueTitle: 'Assigned issue',
    projectKey: 'ONE',
    projectName: 'Project One',
    commentContent: '@user-1 please review',
    authorName: 'Bob',
    ...overrides,
  };
}

function mockApi(o: {
  projects?: unknown;
  issues?: unknown;
  notifications?: unknown;
} = {}) {
  return (path: string, _init?: RequestInit): Promise<Response> => {
    if (path === '/api/me/projects') {
      return Promise.resolve(
        jsonResponse(
          o.projects ?? {
            items: [
              { id: 'project-1', name: 'Project One', key: 'ONE', archived: false },
            ],
            total: 1,
          }
        )
      );
    }
    if (path.startsWith('/api/issues?')) {
      return Promise.resolve(
        jsonResponse(
          o.issues ?? { items: [makeIssue()], total: 1, pagination: { limit: 10, offset: 0, hasNextPage: false } }
        )
      );
    }
    if (path.startsWith('/api/notifications?')) {
      return Promise.resolve(
        jsonResponse(
          o.notifications ?? {
            items: [
              makeNotification(),
              makeNotification({ id: 'n-2', type: 'ASSIGNEE_CHANGED', commentContent: null }),
            ],
            total: 2,
          }
        )
      );
    }
    return Promise.resolve(jsonResponse({}));
  };
}

describe('ProfileView', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('renders the five sections bound to the current user', async () => {
    fetchMock.mockImplementation(mockApi());

    render(
      <FeedbackProvider>
        <ProfileView />
      </FeedbackProvider>
    );

    // Basic info
    expect(await screen.findByTestId('profile-basic-info')).toHaveTextContent('Current User');
    expect(screen.getByTestId('profile-email')).toHaveTextContent('current@example.com');

    // My projects
    expect(await screen.findByTestId('profile-project-project-1')).toHaveTextContent('Project One');

    // Assigned issues + view all link to the assignee filter
    expect(await screen.findByTestId('profile-issue-issue-1')).toHaveTextContent('Assigned issue');
    expect(screen.getByTestId('profile-assigned-view-all')).toHaveAttribute(
      'href',
      '/issues?assigneeId=user-1'
    );

    // Mentions: only MENTION entries, with author and comment context
    expect(await screen.findByTestId('profile-mention-n-1')).toHaveTextContent('Bob');
    expect(screen.getByTestId('profile-mention-n-1')).toHaveTextContent('@user-1 please review');
    expect(screen.queryByTestId('profile-mention-n-2')).toBeNull();

    // Change password form present
    expect(screen.getByTestId('profile-change-password')).toBeInTheDocument();
  });

  it('shows empty states when there is nothing to list', async () => {
    fetchMock.mockImplementation(
      mockApi({
        projects: { items: [], total: 0 },
        issues: { items: [], total: 0, pagination: { limit: 10, offset: 0, hasNextPage: false } },
        notifications: { items: [], total: 0 },
      })
    );

    render(
      <FeedbackProvider>
        <ProfileView />
      </FeedbackProvider>
    );

    expect(await screen.findByText('No projects yet')).toBeInTheDocument();
    expect(await screen.findByText('Nothing assigned to you')).toBeInTheDocument();
    expect(await screen.findByText('No mentions')).toBeInTheDocument();
  });

  it('blocks submit while the confirmation mismatches', async () => {
    fetchMock.mockImplementation(mockApi());
    const user = userEvent.setup();

    render(
      <FeedbackProvider>
        <ProfileView />
      </FeedbackProvider>
    );
    await screen.findByTestId('profile-change-password');

    await user.type(screen.getByLabelText('Current password'), 'old-password');
    await user.type(screen.getByLabelText('New password'), 'new-password-42');
    await user.type(screen.getByLabelText('Confirm new password'), 'different-42');

    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
    expect(screen.getByTestId('submit-change-password')).toBeDisabled();

    const changeCall = fetchMock.mock.calls.find(
      ([p, i]) => p === '/api/me/password' && (i as RequestInit | undefined)?.method === 'PATCH'
    );
    expect(changeCall).toBeUndefined();
  });

  it('changes the password and clears the fields on success', async () => {
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/me/password' && init?.method === 'PATCH') {
        return Promise.resolve(jsonResponse({ success: true }));
      }
      return mockApi()(path, init);
    });
    const user = userEvent.setup();

    render(
      <FeedbackProvider>
        <ProfileView />
      </FeedbackProvider>
    );
    await screen.findByTestId('profile-change-password');

    await user.type(screen.getByLabelText('Current password'), 'old-password');
    await user.type(screen.getByLabelText('New password'), 'new-password-42');
    await user.type(screen.getByLabelText('Confirm new password'), 'new-password-42');
    await user.click(screen.getByTestId('submit-change-password'));

    await waitFor(() => {
      const changeCall = fetchMock.mock.calls.find(
        ([p, i]) => p === '/api/me/password' && (i as RequestInit | undefined)?.method === 'PATCH'
      ) as [string, RequestInit];
      expect(JSON.parse(String(changeCall[1].body))).toEqual({
        oldPassword: 'old-password',
        newPassword: 'new-password-42',
      });
    });

    await waitFor(() => {
      expect(screen.getByLabelText('Current password')).toHaveValue('');
      expect(screen.getByLabelText('New password')).toHaveValue('');
      expect(screen.getByLabelText('Confirm new password')).toHaveValue('');
    });
  });

  it('shows the backend error and keeps the input on failure', async () => {
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/me/password' && init?.method === 'PATCH') {
        return Promise.resolve(
          jsonResponse({ code: 'VALIDATION_ERROR', message: 'The current password is incorrect' }, 400)
        );
      }
      return mockApi()(path, init);
    });
    const user = userEvent.setup();

    render(
      <FeedbackProvider>
        <ProfileView />
      </FeedbackProvider>
    );
    await screen.findByTestId('profile-change-password');

    await user.type(screen.getByLabelText('Current password'), 'wrong-old');
    await user.type(screen.getByLabelText('New password'), 'new-password-42');
    await user.type(screen.getByLabelText('Confirm new password'), 'new-password-42');
    await user.click(screen.getByTestId('submit-change-password'));

    expect(await screen.findByTestId('password-form-error')).toHaveTextContent(
      'The current password is incorrect'
    );
    expect(screen.getByLabelText('Current password')).toHaveValue('wrong-old');
  });
});
