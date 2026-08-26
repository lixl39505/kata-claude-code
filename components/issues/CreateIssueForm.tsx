'use client';

/**
 * Create issue form backed by POST /api/projects/:projectId/issues.
 * The create contract only carries title / description; assignment and other
 * fields are managed from the issue detail page after creation.
 */

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createIssue, createIssueFormSchema } from '@/lib/api/issues';
import { ApiClientError } from '@/lib/api/client';
import { fetchProjects } from '@/lib/api/projects';
import type { Project } from '@/lib/api/projects';
import { FormActions, FormField, FormTextarea } from '@/components/ui/form';

const DEFAULT_ERROR = 'Failed to create the issue. Please try again.';

function friendlyApiError(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.code === 'FORBIDDEN') {
      return 'You can only create issues in projects you are a member of.';
    }
    if (error.code === 'NOT_FOUND') {
      return 'This project does not exist.';
    }
    if (error.code === 'VALIDATION_ERROR') {
      return 'Please check the form and try again.';
    }
    if (error.code === 'NETWORK_ERROR') {
      return 'Unable to reach the server. Please try again.';
    }
  }
  return DEFAULT_ERROR;
}

type FieldErrors = Partial<Record<'title' | 'description', string>>;

export function CreateIssueForm({ initialProjectId }: { initialProjectId?: string }) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState(initialProjectId ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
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

    if (!projectId) {
      setFormError('Please select a project.');
      return;
    }

    const parsed = createIssueFormSchema.safeParse({ title, description });

    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'title' || field === 'description') {
          if (!errors[field]) {
            errors[field] = issue.message;
          }
        }
      }
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const issue = await createIssue(projectId, {
        title: parsed.data.title,
        description: parsed.data.description,
      });
      router.push(`/issues/${issue.id}?projectId=${issue.projectId}`);
    } catch (error) {
      setFormError(friendlyApiError(error));
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6 flex items-center justify-between">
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
          <div className="space-y-1" data-testid="form-field-projectId">
            <label
              htmlFor="projectId"
              className="block text-sm font-medium text-gray-700"
            >
              Project
            </label>
            <select
              id="projectId"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              disabled={submitting}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">Select a project…</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <FormField
          id="title"
          label="Title"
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

        {formError && (
          <p className="text-sm text-red-600" role="alert" data-testid="form-error">
            {formError}
          </p>
        )}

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
