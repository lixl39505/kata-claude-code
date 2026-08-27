'use client';

/**
 * Inline edit form for an issue's title / description.
 *
 * Rendered by the detail page in place of the read-only title + description
 * while editing. Initial values come from the loaded issue; cancel discards
 * local edits without any request; failures keep the user's input so nothing
 * is lost. CONFLICT surfaces through the detail page's shared reload banner
 * (the server's newer data is never silently overwritten).
 */

import { useState } from 'react';
import type { FormEvent } from 'react';
import { issueEditFormSchema, updateIssue } from '@/lib/api/issues';
import type { Issue } from '@/lib/api/issues';
import { ApiClientError } from '@/lib/api/client';
import { FormError, FormField, FormTextarea } from '@/components/ui/form';

const DEFAULT_ERROR = 'The issue could not be saved. Please try again.';

type FieldErrors = Partial<Record<'title' | 'description', string>>;

export function IssueEditForm({
  issue,
  onSaved,
  onConflict,
  onCancel,
}: {
  issue: Issue;
  /** Applies the persisted issue (including the fresh updatedAt) locally. */
  onSaved: (updated: Issue) => void;
  /** Notifies a concurrent modification (CONFLICT) for the shared banner. */
  onConflict: () => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(issue.title);
  const [description, setDescription] = useState(issue.description ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);

    const parsed = issueEditFormSchema.safeParse({ title, description });
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue_ of parsed.error.issues) {
        const field = issue_.path[0];
        if (field === 'title' || field === 'description') {
          if (!errors[field]) {
            errors[field] = issue_.message;
          }
        }
      }
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const updated = await updateIssue(issue.id, {
        title: parsed.data.title,
        // Mirror the backend: an empty description is stored as null
        description: parsed.data.description === '' ? null : parsed.data.description,
        expectedUpdatedAt: issue.updatedAt,
      });
      onSaved(updated);
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'CONFLICT') {
        onConflict();
      } else {
        // Keep the user's input — the form stays editable for a retry.
        setFormError(
          error instanceof ApiClientError && error.code === 'VALIDATION_ERROR'
            ? 'Please check the fields and try again.'
            : DEFAULT_ERROR
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4"
      noValidate
      data-testid="issue-edit-form"
    >
      <FormField
        id="edit-issue-title"
        label="Title"
        required
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        disabled={submitting}
        error={fieldErrors.title}
      />
      <FormTextarea
        id="edit-issue-description"
        label="Description"
        rows={8}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        disabled={submitting}
        placeholder="Add a description…"
        error={fieldErrors.description}
      />
      <FormError error={formError} testId="issue-edit-error" />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
          data-testid="save-issue-edit"
        >
          {submitting ? 'Saving…' : 'Save changes'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
          data-testid="cancel-issue-edit"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
