/**
 * initializeDatabase() fresh-install tests
 *
 * Verifies the bootstrap path with DB_PATH pointing into a directory that
 * does not exist yet (fresh install, bundled server): the directory is
 * created before the database file is opened, the base schema is applied and
 * pending migrations run — leaving a usable database behind.
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

describe('initializeDatabase (fresh install)', () => {
  const originalEnv = process.env.DB_PATH;
  let dbPath: string;

  beforeEach(() => {
    // Point DB_PATH into a directory that does not exist yet
    dbPath = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'init-db-')),
      'nested',
      'db.sqlite'
    );
    process.env.DB_PATH = dbPath;
    jest.resetModules();
  });

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.DB_PATH;
    } else {
      process.env.DB_PATH = originalEnv;
    }
    jest.resetModules();
  });

  it('creates the data directory, applies the schema and runs pending migrations', () => {
    const { initializeDatabase, getDb } = require('@/lib/db');
    const { getMigrationFiles } = require('@/lib/db/migrations/tracking');

    expect(() => initializeDatabase()).not.toThrow();
    expect(fs.existsSync(dbPath)).toBe(true);

    const db = getDb();

    // Base schema applied — core tables exist
    const tables = db
      .prepare(
        "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name IN ('users', 'projects', 'issues')"
      )
      .get() as { count: number };
    expect(tables.count).toBe(3);

    // All pending migrations executed and recorded
    const applied = db
      .prepare('SELECT COUNT(*) AS count FROM _migrations')
      .get() as { count: number };
    expect(applied.count).toBe(getMigrationFiles().length);
  });

  it('is idempotent when called again on an initialized database', () => {
    const { initializeDatabase, getDb } = require('@/lib/db');
    const { getMigrationFiles } = require('@/lib/db/migrations/tracking');

    initializeDatabase();
    const appliedBefore = (getDb().prepare('SELECT COUNT(*) AS count FROM _migrations').get() as {
      count: number;
    }).count;

    expect(() => initializeDatabase()).not.toThrow();
    const appliedAfter = (getDb().prepare('SELECT COUNT(*) AS count FROM _migrations').get() as {
      count: number;
    }).count;

    expect(appliedBefore).toBe(getMigrationFiles().length);
    expect(appliedAfter).toBe(appliedBefore);
  });
});
