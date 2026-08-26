import { getDb } from '@/lib/db';
import { listUsers as listUsersDb } from '@/lib/db/users';
import { requireAuthenticatedUser } from './auth';

/**
 * Public user shape returned to the API layer.
 * Never exposes passwordHash.
 */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * List all registered users. Requires an authenticated user; the caller
 * (project owner) uses this to pick candidates when adding members.
 */
export async function listUsersForCurrentUser(): Promise<PublicUser[]> {
  const db = getDb();
  await requireAuthenticatedUser();

  return listUsersDb(db).map(({ passwordHash: _passwordHash, ...user }) => user);
}
