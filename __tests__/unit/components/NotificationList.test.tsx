/**
 * Tests for the notifications page body
 * (components/notifications/NotificationList.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NotificationList } from '@/components/notifications/NotificationList';
import { FeedbackProvider } from '@/components/ui/feedback';
import { UNREAD_SYNC_EVENT } from '@/components/notifications/unread-sync';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

const pushMock = jest.fn();

jest.mock('next/navigation', () => ({
  usePathname: () => '/notifications',
  useRouter: () => ({ replace: jest.fn(), push: pushMock }),
  useSearchParams: () => new URLSearchParams(''),
}));

function makeNotification(overrides: Record<string, unknown> = {}) {
  return {
    id: 'notif-1',
    userId: 'user-1',
    type: 'MENTION',
    issueId: 'issue-1',
    commentId: 'comment-1',
    projectId: 'project-1',
    isRead: false,
    createdAt: '2026-01-02T03:04:05.000Z',
    issueTitle: 'Bug in checkout',
    projectKey: 'ONE',
    projectName: 'Project One',
    commentContent: 'please take a look @alice',
    authorDisplayName: 'Bob',
    ...overrides,
  };
}

function listResult(items: unknown[], total = items.length) {
  return { items, total };
}

function mockList(payload: unknown, status = 200) {
  return (path: string, init?: RequestInit): Promise<Response> => {
    if (path.startsWith('/api/notifications?')) {
      return Promise.resolve(jsonResponse(payload, status));
    }
    if (path === '/api/notifications/n-1/read' && init?.method === 'PATCH') {
      return Promise.resolve(
        jsonResponse({ success: true, notification: { id: 'n-1', isRead: true } })
      );
    }
    if (path === '/api/notifications/read' && init?.method === 'PATCH') {
      return Promise.resolve(jsonResponse({ success: true, updatedCount: 1 }));
    }
    return Promise.resolve(jsonResponse({}));
  };
}

function withIds() {
  return listResult([
    makeNotification({ id: 'notif-1' }),
    makeNotification({ id: 'notif-2', isRead: true, type: 'ASSIGNEE_CHANGED', commentId: null, commentContent: undefined, authorDisplayName: undefined }),
  ]);
}

function renderList() {
  return render(
    <FeedbackProvider>
      <NotificationList />
    </FeedbackProvider>
  );
}

describe('NotificationList', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    pushMock.mockClear();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('renders notifications with type text and unread/read visual states', async () => {
    fetchMock.mockImplementation(mockList(withIds()));

    renderList();

    expect(await screen.findByTestId('notification-notif-1')).toHaveAttribute(
      'data-unread',
      'true'
    );
    expect(screen.getByTestId('notification-notif-2')).toHaveAttribute('data-unread', 'false');

    expect(screen.getByText('Bob mentioned you in a comment')).toBeInTheDocument();
    expect(screen.getByText(/please take a look @alice/)).toBeInTheDocument();
    expect(screen.getByText('You were assigned to this issue')).toBeInTheDocument();
    expect(screen.getAllByText(/ONE · Bug in checkout/).length).toBe(2);

    // Only unread rows expose mark-read and selection controls
    expect(screen.getByTestId('mark-read-notif-1')).toBeInTheDocument();
    expect(screen.queryByTestId('mark-read-notif-2')).toBeNull();
    expect(screen.queryByTestId('select-notification-notif-2')).toBeNull();
  });

  it('shows an empty state when there are no notifications', async () => {
    fetchMock.mockImplementation(mockList(listResult([])));

    renderList();

    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No notifications');
  });

  it('shows an error state with retry on failure', async () => {
    fetchMock.mockImplementationOnce(
      (_path: string) => Promise.reject(new TypeError('Failed to fetch'))
    );
    const user = userEvent.setup();

    renderList();

    expect(await screen.findByTestId('error-state')).toHaveTextContent('Failed to load');

    fetchMock.mockImplementation(mockList(withIds()));
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByTestId('notification-notif-1')).toBeInTheDocument();
  });

  it('marks a single notification as read, updating state and notifying the badge', async () => {
    const user = userEvent.setup();
    const syncListener = jest.fn();
    window.addEventListener(UNREAD_SYNC_EVENT, syncListener);
    fetchMock.mockImplementation(mockList(withIds()));

    renderList();
    await screen.findByTestId('notification-notif-1');

    await user.click(screen.getByTestId('mark-read-notif-1'));

    await waitFor(() => {
      expect(screen.getByTestId('notification-notif-1')).toHaveAttribute('data-unread', 'false');
    });
    expect(syncListener).toHaveBeenCalledTimes(1);

    const patchCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/notifications/notif-1/read' && init?.method === 'PATCH'
    );
    expect(patchCall).toBeDefined();
    window.removeEventListener(UNREAD_SYNC_EVENT, syncListener);
  });

  it('keeps state unchanged and does not notify the badge when marking fails', async () => {
    const user = userEvent.setup();
    const syncListener = jest.fn();
    window.addEventListener(UNREAD_SYNC_EVENT, syncListener);
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path.startsWith('/api/notifications?')) {
        return Promise.resolve(jsonResponse(withIds()));
      }
      if (init?.method === 'PATCH') {
        return Promise.resolve(
          jsonResponse({ code: 'INTERNAL', message: 'boom' }, 500)
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderList();
    await screen.findByTestId('notification-notif-1');

    await user.click(screen.getByTestId('mark-read-notif-1'));

    expect(await screen.findByTestId('notification-error')).toBeInTheDocument();
    expect(screen.getByTestId('notification-notif-1')).toHaveAttribute('data-unread', 'true');
    expect(syncListener).not.toHaveBeenCalled();
    window.removeEventListener(UNREAD_SYNC_EVENT, syncListener);
  });

  it('marks selected notifications as read in bulk', async () => {
    const user = userEvent.setup();
    const syncListener = jest.fn();
    window.addEventListener(UNREAD_SYNC_EVENT, syncListener);
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path.startsWith('/api/notifications?')) {
        return Promise.resolve(
          jsonResponse(
            listResult([
              makeNotification({ id: 'notif-1' }),
              makeNotification({ id: 'notif-3', isRead: false }),
            ])
          )
        );
      }
      if (path === '/api/notifications/read' && init?.method === 'PATCH') {
        return Promise.resolve(jsonResponse({ success: true, updatedCount: 2 }));
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderList();
    await screen.findByTestId('notification-notif-1');

    await user.click(screen.getByTestId('select-notification-notif-1'));
    await user.click(screen.getByTestId('select-notification-notif-3'));
    expect(screen.getByTestId('selected-count')).toHaveTextContent('2 selected');

    await user.click(screen.getByTestId('mark-selected-read'));

    await waitFor(() => {
      expect(syncListener).toHaveBeenCalledTimes(1);
    });
    const bulkCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/notifications/read' && init?.method === 'PATCH'
    ) as [string, RequestInit];
    expect(JSON.parse(String(bulkCall[1].body))).toEqual({ ids: ['notif-1', 'notif-3'] });
    window.removeEventListener(UNREAD_SYNC_EVENT, syncListener);
  });

  it('marks all as read with an empty body and reloads', async () => {
    const user = userEvent.setup();
    const syncListener = jest.fn();
    window.addEventListener(UNREAD_SYNC_EVENT, syncListener);
    let listCalls = 0;
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path.startsWith('/api/notifications?')) {
        listCalls += 1;
        const read = listCalls > 1;
        return Promise.resolve(
          jsonResponse(
            listResult([
              makeNotification({ id: 'notif-1', isRead: read }),
              makeNotification({ id: 'notif-2', isRead: true, type: 'ASSIGNEE_CHANGED', commentId: null, commentContent: undefined, authorDisplayName: undefined }),
            ])
          )
        );
      }
      if (path === '/api/notifications/read' && init?.method === 'PATCH') {
        return Promise.resolve(jsonResponse({ success: true, updatedCount: 1 }));
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderList();
    await screen.findByTestId('mark-all-read');

    await user.click(screen.getByTestId('mark-all-read'));

    await waitFor(() => {
      expect(syncListener).toHaveBeenCalledTimes(1);
    });
    const bulkCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/notifications/read' && init?.method === 'PATCH'
    ) as [string, RequestInit];
    expect(JSON.parse(String(bulkCall[1].body))).toEqual({});
    // List was reloaded and everything is now read
    await waitFor(() => {
      expect(screen.queryByTestId('mark-all-read')).toBeNull();
    });
    window.removeEventListener(UNREAD_SYNC_EVENT, syncListener);
  });

  it('marks unread notifications as read before jumping to the issue with a comment anchor', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(mockList(withIds()));

    renderList();
    await screen.findByTestId('notification-notif-1');

    await user.click(screen.getByTestId('open-notification-notif-1'));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith(
        '/issues/issue-1?projectId=project-1#comment-comment-1'
      );
    });
    const patchCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/notifications/notif-1/read' && init?.method === 'PATCH'
    );
    expect(patchCall).toBeDefined();
  });

  it('jumps without a comment anchor for assignee notifications', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(mockList(withIds()));

    renderList();
    await screen.findByTestId('notification-notif-2');

    await user.click(screen.getByTestId('open-notification-notif-2'));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith('/issues/issue-1?projectId=project-1');
    });
  });

  it('paginates when there are more notifications than the page size', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 20 }, (_, i) =>
      makeNotification({ id: `notif-${i}`, isRead: true })
    );
    fetchMock.mockImplementation(
      mockList(listResult([...many, makeNotification({ id: 'notif-20', isRead: true })], 21))
    );

    renderList();
    expect(await screen.findByTestId('notification-notif-0')).toBeInTheDocument();
    expect(screen.getByTestId('notification-range')).toHaveTextContent('1–20 of 21');

    await user.click(screen.getByTestId('notification-next'));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([path]) => path.includes('offset=20'))).toBe(true);
    });
  });
});
