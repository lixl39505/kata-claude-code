'use client';

/**
 * Create issue form backed by POST /api/projects/:projectId/issues.
 * The create contract carries title / description / priority; assignment and
 * other fields are managed from the issue detail page after creation.
 */

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createIssue, createIssueFormSchema, ISSUE_PRIORITY_LABELS } from '@/lib/api/issues';
import type { IssuePriority } from '@/lib/api/issues';
import { fetchProjects } from '@/lib/api/projects';
import type { Project } from '@/lib/api/projects';
import { useAuth } from '@/components/auth/AuthProvider';
import { isViewer } from '@/lib/ui/permissions';
import { ErrorState } from '@/components/ui/states';
import { FormActions, FormError, FormField, FormSelect, FormTextarea } from '@/components/ui/form';
import { friendlyApiError } from '@/lib/ui/errors';

const DEFAULT_ERROR = 'Failed to create the issue. Please try again.';

const PRIORITY_OPTIONS = (Object.keys(ISSUE_PRIORITY_LABELS) as IssuePriority[]).map(
  (value) => ({ value, label: ISSUE_PRIORITY_LABELS[value] })
);

type FieldErrors = Partial<Record<'projectId' | 'title' | 'description', string>>;

export function CreateIssueForm({ initialProjectId }: { initialProjectId?: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState(initialProjectId ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<IssuePriority>('MEDIUM');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetchProjects()
      .then((items) => {
        if (!cancelled) setProjects(items);
      })
      .catch(() => {
        // The select stays empty; submit will surface the API error.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);

    const errors: FieldErrors = {};
    if (!projectId) {
      errors.projectId = 'Please select a project.';
    }

    const parsed = createIssueFormSchema.safeParse({ title, description });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'title' || field === 'description') {
          if (!errors[field]) {
            errors[field] = issue.message;
          }
        }
      }
    }

    if (!parsed.success || Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const issue = await createIssue(projectId, {
        title: parsed.data.title,
        description: parsed.data.description,
        priority,
      });
      router.push(`/issues/${issue.id}?projectId=${issue.projectId}`);
    } catch (error) {
      setFormError(
        friendlyApiError(error, DEFAULT_ERROR, {
          FORBIDDEN: 'You can only create issues in projects you are a member of.',
          NOT_FOUND: 'This project does not exist.',
        })
      );
      setSubmitting(false);
    }
  }

  // VIEWER is read-only; direct URL access stops here (the backend would
  // reject the request anyway).
  if (isViewer(user)) {
    return (
      <ErrorState
        title="No access"
        description="Viewers cannot create issues."
      />
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">New Issue</h1>
        <Link
          href={initialProjectId ? `/projects/${initialProjectId}/issues` : '/issues'}
          className="text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          Back to issues
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
        noValidate
      >
        {initialProjectId ? (
          <p className="text-sm text-gray-500">
            Project:{' '}
            <span className="font-medium text-gray-700">
              {projects.find((p) => p.id === initialProjectId)?.key ?? initialProjectId}
            </span>
          </p>
        ) : (
          <FormSelect
            id="projectId"
            label="Project"
            required
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            disabled={submitting}
            error={fieldErrors.projectId}
          >
            <option value="">Select a project…</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.key} — {p.name}
              </option>
            ))}
          </FormSelect>
        )}

        <FormField
          id="title"
          label="Title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={submitting}
          error={fieldErrors.title}
          placeholder="Something needs to be done"
        />

        <FormTextarea
          id="description"
          label="Description"
          rows={6}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={submitting}
          error={fieldErrors.description}
          placeholder="Add more context (optional)"
        />

        <FormSelect
          id="priority"
          label="Priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as IssuePriority)}
          disabled={submitting}
        >
          {PRIORITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </FormSelect>

        <FormError error={formError} testId="form-error" />

        <FormActions>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
            data-testid="submit-create-issue"
          >
            {submitting ? 'Creating…' : 'Create Issue'}
          </button>
          <Link
            href={initialProjectId ? `/projects/${initialProjectId}/issues` : '/issues'}
            className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </Link>
        </FormActions>
      </form>
    </div>
  );
}
