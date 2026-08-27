/**
 * Tests for the shared confirmation dialog (components/ui/ConfirmDialog.tsx).
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

function renderDialog(overrides: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) {
  const props = {
    open: true,
    title: 'Delete this saved view?',
    description: 'It will be removed from your personal views.',
    confirmLabel: 'Delete',
    onConfirm: jest.fn(),
    onCancel: jest.fn(),
    ...overrides,
  };
  render(<ConfirmDialog {...props} />);
  return props;
}

describe('ConfirmDialog', () => {
  it('renders nothing when closed', () => {
    renderDialog({ open: false });

    expect(screen.queryByTestId('confirm-dialog')).toBeNull();
  });

  it('renders title, description and both actions with testids', () => {
    renderDialog();

    const dialog = screen.getByTestId('confirm-dialog');
    expect(dialog).toHaveTextContent('Delete this saved view?');
    expect(dialog).toHaveTextContent('removed from your personal views');
    expect(screen.getByTestId('confirm-dialog-confirm')).toHaveTextContent('Delete');
    expect(screen.getByTestId('confirm-dialog-cancel')).toHaveTextContent('Cancel');
    expect(dialog).toHaveAttribute('role', 'dialog');
  });

  it('invokes onConfirm / onCancel from the buttons', async () => {
    const user = userEvent.setup();
    const props = renderDialog();

    await user.click(screen.getByTestId('confirm-dialog-cancel'));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();

    await user.click(screen.getByTestId('confirm-dialog-confirm'));
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('cancels on Escape', async () => {
    const props = renderDialog();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();
  });

  it('disables both buttons while busy (no repeated confirmation)', async () => {
    const user = userEvent.setup();
    renderDialog({ busy: true });

    expect(screen.getByTestId('confirm-dialog-confirm')).toBeDisabled();
    expect(screen.getByTestId('confirm-dialog-cancel')).toBeDisabled();

    await user.click(screen.getByTestId('confirm-dialog-confirm')).catch(() => undefined);
  });

  it('does not cancel on Escape while busy', () => {
    const props = renderDialog({ busy: true });

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it('shows the failure inside the dialog instead of implying success', () => {
    renderDialog({ error: 'Failed to archive the project. Please try again.' });

    expect(screen.getByTestId('confirm-dialog-error')).toHaveTextContent(
      'Failed to archive the project.'
    );
    // Dialog stays open for retry
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
  });

  it('labels the confirm button as danger styling for destructive operations', () => {
    renderDialog({ danger: true });

    expect(screen.getByTestId('confirm-dialog-confirm').className).toContain('bg-red-600');
  });
});
