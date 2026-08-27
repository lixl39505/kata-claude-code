import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';
import type { UserRole } from '@/lib/validators/auth';

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface UserData {
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
}

const USER_COLUMNS = `
  id,
  email,
  password_hash as passwordHash,
  name,
  role,
  created_at as createdAt,
  updated_at as updatedAt
`;

export function createUser(db: Database.Database, data: UserData): User {
  const now = new Date().toISOString();
  const id = randomUUID();

  const stmt = db.prepare(`
    INSERT INTO users (id, email, password_hash, name, role, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(id, data.email, data.passwordHash, data.name, data.role, now, now);

  return {
    id,
    email: data.email,
    passwordHash: data.passwordHash,
    name: data.name,
    role: data.role,
    createdAt: now,
    updatedAt: now,
  };
}

export function findUserByEmail(db: Database.Database, email: string): User | null {
  const stmt = db.prepare(`
    SELECT ${USER_COLUMNS}
    FROM users
    WHERE email = ?
  `);

  const row = stmt.get(email) as User | undefined;
  return row || null;
}

export function findUserById(db: Database.Database, id: string): User | null {
  const stmt = db.prepare(`
    SELECT ${USER_COLUMNS}
    FROM users
    WHERE id = ?
  `);

  const row = stmt.get(id) as User | undefined;
  return row || null;
}

/**
 * List all users. NOTE: rows include passwordHash — the service layer is
 * responsible for stripping it before returning anything to the API layer.
 */
export function listUsers(db: Database.Database): User[] {
  const stmt = db.prepare(`
    SELECT ${USER_COLUMNS}
    FROM users
    ORDER BY created_at ASC
  `);

  return stmt.all() as User[];
}

/**
 * Count users holding a specific role (e.g. how many admins remain).
 */
export function countUsersByRole(db: Database.Database, role: UserRole): number {
  const stmt = db.prepare(`
    SELECT COUNT(*) as count
    FROM users
    WHERE role = ?
  `);

  const result = stmt.get(role) as { count: number };
  return result.count;
}

/**
 * Count all users. Used by registration to bootstrap the first account
 * as ADMIN on a fresh system.
 */
export function countUsers(db: Database.Database): number {
  const stmt = db.prepare('SELECT COUNT(*) as count FROM users');
  const result = stmt.get() as { count: number };
  return result.count;
}

/**
 * Update a user's system role. Returns the updated user or null if not found.
 */
export function updateUserRole(
  db: Database.Database,
  id: string,
  role: UserRole
): User | null {
  const now = new Date().toISOString();

  const stmt = db.prepare(`
    UPDATE users
    SET role = ?, updated_at = ?
    WHERE id = ?
  `);

  const result = stmt.run(role, now, id);

  if (result.changes === 0) {
    return null;
  }

  return findUserById(db, id);
}

export function updateUser(
  db: Database.Database,
  id: string,
  updates: Partial<Omit<UserData, 'email'>>
): User | null {
  const current = findUserById(db, id);
  if (!current) return null;

  const now = new Date().toISOString();
  const fields: string[] = [];
  const values: (string | number)[] = [];

  if (updates.passwordHash !== undefined) {
    fields.push('password_hash = ?');
    values.push(updates.passwordHash);
  }
  if (updates.name !== undefined) {
    fields.push('name = ?');
    values.push(updates.name);
  }
  if (updates.role !== undefined) {
    fields.push('role = ?');
    values.push(updates.role);
  }

  if (fields.length === 0) return current;

  fields.push('updated_at = ?');
  values.push(now);
  values.push(id);

  const stmt = db.prepare(`
    UPDATE users
    SET ${fields.join(', ')}
    WHERE id = ?
  `);

  stmt.run(...values);

  return findUserById(db, id);
}

/**
 * Extract local part from email address.
 * For example, "user@example.com" -> "user"
 *
 * @param email - The email address
 * @returns The local part of the email, or null if invalid
 */
export function getEmailLocalPart(email: string): string | null {
  if (!email || !email.includes('@')) {
    return null;
  }

  const parts = email.split('@');
  if (parts.length !== 2 || parts[0].length === 0) {
    return null;
  }

  return parts[0].toLowerCase();
}
