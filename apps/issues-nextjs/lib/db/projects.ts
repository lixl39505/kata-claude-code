import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';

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

export interface ProjectData {
  ownerId: string;
  name: string;
  key: string;
  description: string | null;
}

interface ProjectRow {
  id: string;
  ownerId: string;
  name: string;
  key: string;
  description: string | null;
  archived: number;
  createdAt: string;
  updatedAt: string;
}

const PROJECT_COLUMNS = `
  id, owner_id as ownerId, name, key, description, archived, created_at as createdAt, updated_at as updatedAt
`;

function mapProjectRow(row: ProjectRow | undefined): Project | null {
  if (!row) {
    return null;
  }
  return { ...row, archived: !!row.archived };
}

export function createProject(db: Database.Database, data: ProjectData): Project {
  const now = new Date().toISOString();
  const id = randomUUID();

  const stmt = db.prepare(`
    INSERT INTO projects (id, owner_id, name, key, description, archived, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 0, ?, ?)
  `);

  stmt.run(id, data.ownerId, data.name, data.key, data.description, now, now);

  return {
    id,
    ownerId: data.ownerId,
    name: data.name,
    key: data.key,
    description: data.description,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function findProjectById(db: Database.Database, id: string): Project | null {
  const stmt = db.prepare(`
    SELECT ${PROJECT_COLUMNS}
    FROM projects
    WHERE id = ?
  `);

  const row = stmt.get(id) as ProjectRow | undefined;
  return mapProjectRow(row);
}

/**
 * Load several projects by id in created_at order. Used for membership-scoped
 * listings (e.g. the profile's "my projects"); an empty id list returns [].
 */
export function findProjectsByIds(db: Database.Database, ids: string[]): Project[] {
  if (ids.length === 0) {
    return [];
  }

  const placeholders = ids.map(() => '?').join(',');
  const stmt = db.prepare(`
    SELECT ${PROJECT_COLUMNS}
    FROM projects
    WHERE id IN (${placeholders})
    ORDER BY created_at ASC
  `);

  const rows = stmt.all(...ids) as ProjectRow[];
  return rows.map((row) => mapProjectRow(row) as Project);
}

export function findProjectsByOwnerId(db: Database.Database, ownerId: string): Project[] {
  const stmt = db.prepare(`
    SELECT ${PROJECT_COLUMNS}
    FROM projects
    WHERE owner_id = ?
    ORDER BY created_at DESC
  `);

  const rows = stmt.all(ownerId) as ProjectRow[];
  return rows.map((row) => mapProjectRow(row) as Project);
}

/**
 * List all projects (newest first). Used by ADMIN users who can see every
 * project regardless of membership.
 */
export function listProjects(db: Database.Database): Project[] {
  const stmt = db.prepare(`
    SELECT ${PROJECT_COLUMNS}
    FROM projects
    ORDER BY created_at DESC
  `);

  const rows = stmt.all() as ProjectRow[];
  return rows.map((row) => mapProjectRow(row) as Project);
}

export function findProjectByOwnerAndKey(
  db: Database.Database,
  ownerId: string,
  key: string
): Project | null {
  const stmt = db.prepare(`
    SELECT ${PROJECT_COLUMNS}
    FROM projects
    WHERE owner_id = ? AND key = ?
  `);

  const row = stmt.get(ownerId, key) as ProjectRow | undefined;
  return mapProjectRow(row);
}

export function setProjectArchived(db: Database.Database, id: string): Project | null {
  const stmt = db.prepare(`
    UPDATE projects
    SET archived = 1, updated_at = ?
    WHERE id = ?
  `);

  stmt.run(new Date().toISOString(), id);

  return findProjectById(db, id);
}
