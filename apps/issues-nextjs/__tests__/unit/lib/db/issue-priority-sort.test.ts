/**
 * Issue priority DB-layer tests: business-weight sorting (never lexicographic)
 * and exact-match priority filtering with combinations.
 */

import Database from 'better-sqlite3';
import { findIssuesWithFilters, countIssuesWithFilters } from '@/lib/db/issues';

describe('Issue priority query layer', () => {
  let db: Database.Database;

  beforeAll(() => {
    db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    db.exec(`
      CREATE TABLE issues (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL,
        close_reason TEXT,
        priority TEXT NOT NULL DEFAULT 'MEDIUM',
        created_by_id TEXT NOT NULL,
        assignee_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (status IN ('OPEN', 'CLOSED'))
      );
    `);

    const insert = db.prepare(
      'INSERT INTO issues (id, project_id, title, status, priority, created_by_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    // Lexicographic order would be HIGH < LOW < MEDIUM < URGENT — the
    // business order must be URGENT > HIGH > MEDIUM > LOW instead
    insert.run('u1', 'p1', 'Urgent', 'OPEN', 'URGENT', 'user', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    insert.run('h1', 'p1', 'High', 'OPEN', 'HIGH', 'user', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    insert.run('m1', 'p1', 'Medium', 'OPEN', 'MEDIUM', 'user', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    insert.run('l1', 'p1', 'Low', 'OPEN', 'LOW', 'user', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    // Same priority, different updatedAt — the secondary sort must be stable
    insert.run('m2', 'p1', 'Medium newer', 'OPEN', 'MEDIUM', 'user', '2026-01-01T00:00:00.000Z', '2026-01-05T00:00:00.000Z');
    // Closed URGENT in another project for combination checks; newer
    // updatedAt so the secondary sort within URGENT is deterministic
    insert.run('u2', 'p2', 'Urgent closed', 'CLOSED', 'URGENT', 'user', '2026-01-01T00:00:00.000Z', '2026-01-07T00:00:00.000Z');
  });

  afterAll(() => {
    db.close();
  });

  describe('sorting', () => {
    it('sorts descending by business weight (not string order)', () => {
      const rows = findIssuesWithFilters(db, {}, { offset: 0, limit: 20 }, { sortBy: 'priority', order: 'desc' });
      expect(rows.map((r) => r.id)).toEqual(['u2', 'u1', 'h1', 'm2', 'm1', 'l1']);
    });

    it('sorts ascending by business weight', () => {
      const rows = findIssuesWithFilters(db, {}, { offset: 0, limit: 20 }, { sortBy: 'priority', order: 'asc' });
      // Secondary sort stays updatedAt DESC in both directions
      expect(rows.map((r) => r.id)).toEqual(['l1', 'm2', 'm1', 'h1', 'u2', 'u1']);
    });

    it('uses a stable updatedAt DESC secondary sort within the same priority', () => {
      const rows = findIssuesWithFilters(db, {}, { offset: 0, limit: 20 }, { sortBy: 'priority', order: 'desc' });
      const medium = rows.filter((r) => r.priority === 'MEDIUM');
      expect(medium.map((r) => r.id)).toEqual(['m2', 'm1']);
    });

    it('keeps the createdAt sort untouched for non-priority sorting', () => {
      const rows = findIssuesWithFilters(db, {}, { offset: 0, limit: 20 }, { sortBy: 'createdAt', order: 'desc' });
      expect(rows[0].id).toBe('u1'); // newest created_at first (all equal -> stable)
    });
  });

  describe('filtering', () => {
    it('filters by an exact priority match', () => {
      const rows = findIssuesWithFilters(db, { priority: 'URGENT' }, { offset: 0, limit: 20 }, { sortBy: 'createdAt', order: 'desc' });
      expect(rows.map((r) => r.priority)).toEqual(['URGENT', 'URGENT']);
      expect(countIssuesWithFilters(db, { priority: 'URGENT' })).toBe(2);
    });

    it('combines with project and state filters', () => {
      const rows = findIssuesWithFilters(
        db,
        { priority: 'URGENT', projectId: 'p2', status: 'CLOSED' },
        { offset: 0, limit: 20 },
        { sortBy: 'createdAt', order: 'desc' }
      );
      expect(rows.map((r) => r.id)).toEqual(['u2']);
      expect(countIssuesWithFilters(db, { priority: 'URGENT', projectId: 'p2', status: 'CLOSED' })).toBe(1);
    });
  });
});
