'use client';

/**
 * Create project form backed by POST /api/projects.
 * Frontend validation mirrors the backend schema for UX only;
 * the backend remains the final source of validation.
 */

import { useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import { createProject, createProjectFormSchema } from '@/lib/api/projects';
import { friendlyApiError } from '@/lib/ui/errors';
import { isAdmin } from '@/lib/ui/permissions';
import { ErrorState } from '@/components/ui/states';
import { FormActions, FormError, FormField, FormTextarea } from '@/components/ui/form';

const DEFAULT_ERROR = 'Failed to create the project. Please try again.';

type FieldErrors = Partial<Record<'name' | 'key' | 'description', string>>;

export function CreateProjectForm() {
  const router = useRouter();
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);

    const parsed = createProjectFormSchema.safeParse({
      name,
      key,
      description,
    });
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'name' || field === 'key' || field === 'description') {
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
      const project = await createProject({
        name: parsed.data.name,
        key: parsed.data.key,
        description: parsed.data.description,
      });
      router.push(`/projects/${project.id}`);
    } catch (error) {
      setFormError(
        friendlyApiError(error, DEFAULT_ERROR, {
          CONFLICT: 'A project with this key already exists.',
        })
      );
      setSubmitting(false);
    }
  }

  // Project creation is admin-only; direct URL access by others stops here
  // (the backend would reject the request anyway).
  if (!isAdmin(user)) {
    return (
      <ErrorState
        title="No access"
        description="Only admins can create projects."
      />
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">New Project</h1>
        <Link
          href="/projects"
          className="text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          Back to projects
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
        noValidate
      >
        <FormField
          id="name"
          label="Name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={submitting}
          error={fieldErrors.name}
          placeholder="My project"
        />

        <FormField
          id="key"
          label="Key"
          required
          value={key}
          onChange={(e) => setKey(e.target.value)}
          disabled={submitting}
          error={fieldErrors.key}
          hint="2–20 characters, letters / numbers / underscores. Stored upper-case."
          placeholder="PROJ"
        />

        <FormTextarea
          id="description"
          label="Description"
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={submitting}
          error={fieldErrors.description}
          placeholder="What is this project about? (optional)"
        />

        <FormError error={formError} testId="form-error" />

        <FormActions>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
            data-testid="submit-create-project"
          >
            {submitting ? 'Creating…' : 'Create Project'}
          </button>
          <Link
            href="/projects"
            className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </Link>
        </FormActions>
      </form>
    </div>
  );
}
