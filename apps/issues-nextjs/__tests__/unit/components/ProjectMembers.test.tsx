/**
 * Tests for the project members section (components/projects/ProjectMembers.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProjectMembers } from '@/components/projects/ProjectMembers';
import { FeedbackProvider } from '@/components/ui/feedback';
import type { ProjectMember } from '@/lib/api/projects';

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

import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

function makeMember(overrides: Partial<ProjectMember> = {}): ProjectMember {
  return {
    id: 'member-1',
    projectId: 'project-1',
    userId: 'user-1',
    role: 'OWNER',
    name: 'Alice',
    email: 'alice@example.com',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const ownerMember = makeMember();
const normalMember = makeMember({
  id: 'member-2',
  userId: 'user-2',
  role: 'MEMBER',
  name: 'Bob',
  email: 'bob@example.com',
});

const users = [
  { id: 'user-1', email: 'alice@example.com', name: 'Alice', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'user-2', email: 'bob@example.com', name: 'Bob', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'user-3', email: 'carol@example.com', name: 'Carol', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
];

function renderMembers(
  members: ProjectMember[],
  { canManage = true, onRefresh = jest.fn() } = {}
) {
  return {
    onRefresh,
    ...render(
      <FeedbackProvider>
        <ProjectMembers
          projectId="project-1"
          members={members}
          canManage={canManage}
          onRefresh={onRefresh}
        />
      </FeedbackProvider>
    ),
  };
}

describe('ProjectMembers', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/users') return Promise.resolve(jsonResponse({ items: users, total: users.length }));
      return Promise.resolve(jsonResponse({}));
    });
  });

  afterEach(() => {
    fetchMock.mockReset();
    jest.restoreAllMocks();
  });

  it('renders the member list with roles and avatars', () => {
    renderMembers([ownerMember, normalMember]);

    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getAllByText('OWNER')).toHaveLength(1);
    expect(screen.getAllByText('MEMBER')).toHaveLength(1);
    expect(screen.getByText('Members (2)')).toBeInTheDocument();
  });

  it('offers only non-members as add candidates', async () => {
    const user = userEvent.setup();
    renderMembers([ownerMember, normalMember]);

    await user.click(screen.getByTestId('add-member-toggle'));
    await screen.findByTestId('member-candidate-select');

    const options = Array.from(
      screen.getByTestId('member-candidate-select').querySelectorAll('option')
    );
    // Alice and Bob are already members; only Carol is a candidate
    expect(options.map((o) => o.textContent)).toEqual([
      'Select a user…',
      'Carol (carol@example.com)',
    ]);
  });

  it('adds a member and refreshes the list on success', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/users') return Promise.resolve(jsonResponse({ items: users, total: users.length }));
      if (path === '/api/projects/project-1/members' && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse(
            makeMember({
              id: 'member-3',
              userId: 'user-3',
              name: 'Carol',
              email: 'carol@example.com',
            }),
            201
          )
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    const { onRefresh } = renderMembers([ownerMember]);

    await user.click(screen.getByTestId('add-member-toggle'));
    await screen.findByTestId('member-candidate-select');
    await user.selectOptions(screen.getByTestId('member-candidate-select'), 'user-3');
    await user.click(screen.getByTestId('submit-add-member'));

    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalled();
    });
    const postCall = fetchMock.mock.calls.find(
      ([path, init]) =>
        path === '/api/projects/project-1/members' && init?.method === 'POST'
    ) as [string, RequestInit];
    expect(JSON.parse(String(postCall[1].body))).toEqual({ userId: 'user-3' });
  });

  it('shows an explicit error when adding a duplicate member', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/users') return Promise.resolve(jsonResponse({ items: users, total: users.length }));
      if (path === '/api/projects/project-1/members' && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse(
            { code: 'CONFLICT', message: 'User is already a member of this project' },
            409
          )
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderMembers([ownerMember]);

    await user.click(screen.getByTestId('add-member-toggle'));
    await screen.findByTestId('member-candidate-select');
    await user.selectOptions(screen.getByTestId('member-candidate-select'), 'user-3');
    await user.click(screen.getByTestId('submit-add-member'));

    expect(await screen.findByTestId('add-member-error')).toHaveTextContent(
      'This user is already a member of the project.'
    );
  });

  it('removes a member after confirmation and refreshes the list', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/users') return Promise.resolve(jsonResponse({ items: users, total: users.length }));
      if (
        path === '/api/projects/project-1/members/user-2' &&
        init?.method === 'DELETE'
      ) {
        return Promise.resolve(jsonResponse({ success: true }));
      }
      return Promise.resolve(jsonResponse({}));
    });

    const { onRefresh } = renderMembers([ownerMember, normalMember]);

    await user.click(screen.getByTestId('remove-member-user-2'));

    // Confirmation dialog names the member before the request goes out
    expect(await screen.findByTestId('confirm-dialog')).toHaveTextContent(
      'Bob will lose access to this project.'
    );
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalled();
    });
    expect(await screen.findByTestId('toast')).toHaveTextContent('Member removed.');
  });

  it('does not call the API when the removal confirmation is cancelled', async () => {
    const user = userEvent.setup();

    renderMembers([ownerMember, normalMember]);

    await user.click(screen.getByTestId('remove-member-user-2'));

    await screen.findByTestId('confirm-dialog');
    await user.click(screen.getByTestId('confirm-dialog-cancel'));

    expect(fetchMock.mock.calls.filter(([path]) => path.includes('/members/'))).toHaveLength(0);
    expect(screen.queryByTestId('confirm-dialog')).toBeNull();
  });

  it('surfaces the backend error when the member still has unclosed issues', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/users') return Promise.resolve(jsonResponse({ items: users, total: users.length }));
      if (init?.method === 'DELETE') {
        return Promise.resolve(
          jsonResponse(
            {
              code: 'VALIDATION_ERROR',
              message: 'Cannot remove member with 2 unclosed issue(s) assigned',
            },
            400
          )
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderMembers([ownerMember, normalMember]);

    await user.click(screen.getByTestId('remove-member-user-2'));
    await user.click(await screen.findByTestId('confirm-dialog-confirm'));

    // Backend VALIDATION_ERROR copy surfaces inside the open dialog
    expect(await screen.findByTestId('confirm-dialog-error')).toHaveTextContent(
      'Cannot remove member with 2 unclosed issue(s) assigned'
    );
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
  });

  it('hides the remove button for the last owner', () => {
    renderMembers([ownerMember]);

    expect(screen.queryByTestId('remove-member-user-1')).toBeNull();
  });

  it('shows remove buttons for owners when another owner exists', () => {
    const secondOwner = makeMember({
      id: 'member-3',
      userId: 'user-3',
      role: 'OWNER',
      name: 'Carol',
      email: 'carol@example.com',
    });

    renderMembers([ownerMember, normalMember, secondOwner]);

    expect(screen.getByTestId('remove-member-user-1')).toBeInTheDocument();
    expect(screen.getByTestId('remove-member-user-2')).toBeInTheDocument();
    expect(screen.getByTestId('remove-member-user-3')).toBeInTheDocument();
  });

  it('is read-only for non-owners', async () => {
    renderMembers([ownerMember, normalMember], { canManage: false });

    expect(screen.queryByTestId('add-member-toggle')).toBeNull();
    expect(screen.queryByTestId('remove-member-user-2')).toBeNull();
    // Candidates endpoint is not even fetched
    await waitFor(() => {
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  it('shows a friendly message when there are no candidates left', async () => {
    const user = userEvent.setup();
    // All registered users are already members
    const allMembers = users.map((u, i) =>
      makeMember({
        id: `member-${i}`,
        userId: u.id,
        name: u.name,
        email: u.email,
        role: i === 0 ? 'OWNER' : 'MEMBER',
      })
    );

    renderMembers(allMembers);

    await user.click(screen.getByTestId('add-member-toggle'));

    expect(await screen.findByTestId('no-candidates')).toHaveTextContent(
      'No other registered users to add.'
    );
    expect(screen.getByTestId('submit-add-member')).toBeDisabled();
  });
});
