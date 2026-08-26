/**
 * Project API client.
 *
 * Mirrors the actual backend contract of /api/projects* endpoints.
 * Note: the list endpoint returns a bare array (not { items, total });
 * the create endpoint requires a project key unique per owner.
 */

import { z } from 'zod';
import { apiFetch } from './client';

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  key: string;
  description: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ProjectMemberRole = 'OWNER' | 'MEMBER';

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  role: ProjectMemberRole;
  displayName: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMembersResult {
  items: ProjectMember[];
  total: number;
}

export interface CreateProjectInput {
  name: string;
  key: string;
  description?: string;
}

export interface ArchiveProjectResult {
  id: string;
  archived: boolean;
}

/**
 * Frontend mirror of the backend createProjectSchema.
 * Used for UX only — the backend remains the final source of validation.
 */
export const createProjectFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  key: z
    .string()
    .trim()
    .min(2, 'Key must be at least 2 characters')
    .max(20, 'Key must be at most 20 characters')
    .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, {
      message:
        'Key must start with a letter and contain only letters, numbers, and underscores',
    }),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters'),
});

export type CreateProjectFormValues = z.infer<typeof createProjectFormSchema>;

/**
 * Fetch the projects accessible to the current user.
 *
 * @throws {ApiClientError} UNAUTHENTICATED (401) when not signed in
 */
export function fetchProjects(): Promise<Project[]> {
  return apiFetch<Project[]>('/api/projects');
}

/**
 * Create a new project. The backend upper-cases the key.
 *
 * @throws {ApiClientError} VALIDATION_ERROR on invalid input, CONFLICT when the key already exists
 */
export function createProject(input: CreateProjectInput): Promise<Project> {
  return apiFetch<Project>('/api/projects', {
    method: 'POST',
    body: input,
  });
}

/**
 * Fetch a single project by ID.
 *
 * @throws {ApiClientError} NOT_FOUND (404) / FORBIDDEN (403) when inaccessible
 */
export function fetchProject(id: string): Promise<Project> {
  return apiFetch<Project>(`/api/projects/${id}`);
}

/**
 * Fetch the members of a project.
 *
 * @throws {ApiClientError} NOT_FOUND (404) / FORBIDDEN (403) when inaccessible
 */
export function fetchProjectMembers(id: string): Promise<ProjectMembersResult> {
  return apiFetch<ProjectMembersResult>(`/api/projects/${id}/members`);
}

/**
 * Archive a project (project owners only, idempotent).
 *
 * @throws {ApiClientError} FORBIDDEN (403) when the user is not an owner
 */
export function archiveProject(id: string): Promise<ArchiveProjectResult> {
  return apiFetch<ArchiveProjectResult>(`/api/projects/${id}/archive`, {
    method: 'PATCH',
  });
}

/**
 * Add a member to a project (project owners only; role defaults to MEMBER).
 *
 * @throws {ApiClientError} CONFLICT (409) when the user is already a member
 */
export function addProjectMember(
  projectId: string,
  input: { userId: string }
): Promise<ProjectMember> {
  return apiFetch<ProjectMember>(`/api/projects/${projectId}/members`, {
    method: 'POST',
    body: input,
  });
}

/**
 * Remove a member from a project (project owners only).
 *
 * @throws {ApiClientError} VALIDATION_ERROR when the member still has unclosed
 * issues assigned or is the last owner
 */
export function removeProjectMember(
  projectId: string,
  userId: string
): Promise<{ success: boolean }> {
  return apiFetch<{ success: boolean }>(
    `/api/projects/${projectId}/members/${userId}`,
    { method: 'DELETE' }
  );
}
