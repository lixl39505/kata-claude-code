/**
 * Tests for the shared form building blocks (components/ui/form.tsx):
 * required markers, hidden labels, FormSelect and FormError.
 */

import { render, screen } from '@testing-library/react';
import {
  FormError,
  FormField,
  FormSelect,
  FormTextarea,
} from '@/components/ui/form';

describe('form building blocks', () => {
  it('renders the required asterisk outside the label text', () => {
    render(<FormField id="name" label="Name" required />);

    // Accessible label text stays exactly "Name" (getByLabelText exact match)
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-required', 'true');
    const wrapper = screen.getByTestId('form-field-name');
    expect(wrapper.querySelector('.text-red-600')).not.toBeNull(); // asterisk
  });

  it('omits the asterisk and aria-required when not required', () => {
    render(<FormField id="name" label="Name" />);

    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-required');
    expect(screen.getByTestId('form-field-name').querySelector('.text-red-600')).toBeNull();
  });

  it('keeps the label accessible but visually hidden with hideLabel', () => {
    render(<FormTextarea id="new-comment" label="New comment" hideLabel rows={3} />);

    const label = screen.getByLabelText('New comment');
    expect(label).toBeInTheDocument();
    // sr-only sits on the wrapping label block, not the <label> itself
    expect(screen.getByTestId('form-field-new-comment').firstElementChild).toHaveClass(
      'sr-only'
    );
  });

  it('marks the control invalid and wires the error message when error is set', () => {
    render(<FormField id="email" label="Email" error="Email is required" />);

    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'email-error');
    expect(screen.getByRole('alert')).toHaveTextContent('Email is required');
  });

  it('FormSelect renders options with the same label/error conventions', () => {
    render(
      <FormSelect id="project" label="Project" required error="Please select a project.">
        <option value="">Select…</option>
        <option value="p1">ONE — Project One</option>
      </FormSelect>
    );

    const select = screen.getByLabelText('Project');
    expect(select).toHaveAttribute('aria-required', 'true');
    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(
      Array.from(select.querySelectorAll('option')).map((o) => o.textContent)
    ).toEqual(['Select…', 'ONE — Project One']);
    expect(screen.getByRole('alert')).toHaveTextContent('Please select a project.');
  });

  it('FormError renders nothing without a message', () => {
    const { container } = render(<FormError error={null} testId="form-error" />);
    expect(container.querySelector('[data-testid="form-error"]')).toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('FormError renders the message with role=alert and the given testid', () => {
    render(<FormError error="Something failed." testId="form-error" />);
    expect(screen.getByTestId('form-error')).toHaveTextContent('Something failed.');
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
