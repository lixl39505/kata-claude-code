/**
 * Tests for the shared toast feedback (components/ui/feedback.tsx).
 */

import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FeedbackProvider, useFeedback } from '@/components/ui/feedback';

function ToastTrigger({ message, tone }: { message: string; tone?: 'success' | 'error' }) {
  const { showToast } = useFeedback();
  return (
    <button type="button" onClick={() => showToast(message, tone)} data-testid="trigger">
      show
    </button>
  );
}

function renderTrigger(message = 'Saved.', tone?: 'success' | 'error') {
  return render(
    <FeedbackProvider>
      <ToastTrigger message={message} tone={tone} />
    </FeedbackProvider>
  );
}

describe('FeedbackProvider toasts', () => {
  let user: ReturnType<typeof userEvent.setup>;

  beforeEach(() => {
    jest.useFakeTimers();
    user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders a success toast as a status announcement', async () => {
    renderTrigger('Project archived.');
    await user.click(screen.getByTestId('trigger'));

    const toast = await screen.findByTestId('toast');
    expect(toast).toHaveTextContent('Project archived.');
    expect(toast).toHaveAttribute('role', 'status');
    expect(screen.getByTestId('toast-viewport')).toBeInTheDocument();
  });

  it('renders an error toast as an alert', async () => {
    renderTrigger('Failed to save.', 'error');
    await user.click(screen.getByTestId('trigger'));

    expect(await screen.findByTestId('toast')).toHaveAttribute('role', 'alert');
  });

  it('auto-dismisses the toast after a few seconds', async () => {
    renderTrigger('Saved.');
    await user.click(screen.getByTestId('trigger'));

    expect(await screen.findByTestId('toast')).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(4000);
    });

    await waitFor(() => {
      expect(screen.queryByTestId('toast')).toBeNull();
    });
  });

  it('can be dismissed by clicking', async () => {
    renderTrigger('Saved.');
    await user.click(screen.getByTestId('trigger'));

    const toast = await screen.findByTestId('toast');
    await user.click(toast);

    await waitFor(() => {
      expect(screen.queryByTestId('toast')).toBeNull();
    });
  });

  it('stacks multiple toasts', async () => {
    renderTrigger('First.');
    await user.click(screen.getByTestId('trigger'));
    await user.click(screen.getByTestId('trigger'));

    await waitFor(() => {
      expect(screen.getAllByTestId('toast')).toHaveLength(2);
    });
  });
});
