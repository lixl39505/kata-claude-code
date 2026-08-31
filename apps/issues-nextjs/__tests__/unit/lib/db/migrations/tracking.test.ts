/**
 * Migration tracking tests
 *
 * Focus: migration file discovery (getMigrationsDir / getMigrationFiles /
 * resolveMigrationsDir) must work both from the source layout (ts-jest,
 * __dirname is the real source directory) and from the bundled Next.js
 * server layout, where __dirname is rewritten to a virtual path and the
 * project-root fallback (process.cwd()) has to take over.
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

import {
  getMigrationFiles,
  getMigrationsDir,
  resolveMigrationsDir,
} from '@/lib/db/migrations/tracking';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'migrations-'));
}

function createMigrationFile(dir: string, version: string): void {
  fs.writeFileSync(path.join(dir, `${version}.sql`), 'SELECT 1;');
}

describe('resolveMigrationsDir', () => {
  it('picks the first candidate that contains migration SQL files', () => {
    const emptyDir = makeTempDir();
    const migrationsDir = makeTempDir();
    createMigrationFile(migrationsDir, '001_add_thing');

    expect(resolveMigrationsDir([emptyDir, migrationsDir])).toBe(migrationsDir);
  });

  it('skips candidates without any .sql file even when they exist', () => {
    const nonSqlDir = makeTempDir();
    fs.writeFileSync(path.join(nonSqlDir, 'index.ts'), 'export {};');
    const migrationsDir = makeTempDir();
    createMigrationFile(migrationsDir, '001_add_thing');

    expect(resolveMigrationsDir([nonSqlDir, migrationsDir])).toBe(migrationsDir);
  });

  it('skips nonexistent candidates', () => {
    const migrationsDir = makeTempDir();
    createMigrationFile(migrationsDir, '001_add_thing');
    const missingDir = path.join(makeTempDir(), 'does-not-exist');

    expect(resolveMigrationsDir([missingDir, migrationsDir])).toBe(migrationsDir);
  });

  it('returns the last candidate when no candidate contains migration files', () => {
    const missingDir = path.join(os.tmpdir(), 'migrations-missing-a');
    const missingDir2 = path.join(os.tmpdir(), 'migrations-missing-b');

    expect(resolveMigrationsDir([missingDir, missingDir2])).toBe(missingDir2);
  });
});

describe('getMigrationsDir / getMigrationFiles', () => {
  it('resolves a directory that exists and contains migration SQL files', () => {
    const migrationsDir = getMigrationsDir();

    expect(fs.existsSync(migrationsDir)).toBe(true);
    expect(fs.readdirSync(migrationsDir).some((file) => file.endsWith('.sql'))).toBe(true);
  });

  it('lists migration files sorted in version order', () => {
    const files = getMigrationFiles();

    expect(files.length).toBeGreaterThan(0);
    expect(files.every((file) => file.endsWith('.sql'))).toBe(true);
    expect(files).toEqual([...files].sort());

    // Only .sql files are listed — the sibling .ts modules are excluded
    expect(files.every((file) => !file.endsWith('.ts'))).toBe(true);
  });

  it('resolves the same directory for the runner file listing and execution', () => {
    // runMigrations() consumes both, so they must agree
    const versions = getMigrationFiles().map((file) => file.replace(/\.sql$/, ''));
    const migrationsDir = getMigrationsDir();

    expect(versions.length).toBeGreaterThan(0);
    versions.forEach((version) => {
      expect(fs.existsSync(path.join(migrationsDir, `${version}.sql`))).toBe(true);
    });
  });
});
