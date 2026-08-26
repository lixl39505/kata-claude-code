/**
 * Tests for the unread notification badge (components/notifications/UnreadCountBadge.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import { UnreadCountBadge } from '@/components/notifications/UnreadCountBadge';
import { notifyUnreadChanged } from '@/components/notifications/unread-sync';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

describe('UnreadCountBadge', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('fetches the unread count and displays it when positive', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ count: 5 }));

    render(<UnreadCountBadge />);

    const badge = await screen.findByTestId('unread-count-badge');
    expect(badge).toHaveTextContent('5');
    expect(screen.getByLabelText('5 unread notifications')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/notifications/unread-count', expect.anything());
  });

  it('caps the displayed count at 99+', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ count: 120 }));

    render(<UnreadCountBadge />);

    expect(await screen.findByTestId('unread-count-badge')).toHaveTextContent('99+');
  });

  it('renders nothing when there are no unread notifications', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ count: 0 }));

    const { container } = render(<UnreadCountBadge />);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/notifications/unread-count', expect.anything())
    );
    expect(container.querySelector('[data-testid="unread-count-badge"]')).toBeNull();
  });

  it('degrades silently (no crash, no badge) when the count request fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const { container } = render(<UnreadCountBadge />);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/notifications/unread-count', expect.anything())
    );
    expect(container.querySelector('[data-testid="unread-count-badge"]')).toBeNull();
  });

  it('re-fetches the real count when read state changes elsewhere', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ count: 3 }));
    fetchMock.mockResolvedValue(jsonResponse({ count: 1 }));

    render(<UnreadCountBadge />);

    expect(await screen.findByTestId('unread-count-badge')).toHaveTextContent('3');

    notifyUnreadChanged();

    await waitFor(() => {
      expect(screen.getByTestId('unread-count-badge')).toHaveTextContent('1');
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith('/api/notifications/unread-count', expect.anything());
  });
});