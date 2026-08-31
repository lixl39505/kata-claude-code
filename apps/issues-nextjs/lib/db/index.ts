import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
export { executeInTransaction, executeInTransactionAsync } from './transaction';
export * from './project-members';
export * from './issue-comment-mentions';
export * from './notifications';
export * from './migrations/tracking';
export * from './migrations';
export { runMigrations } from './migrations/runner';

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'database.sqlite');

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

export function initializeDatabase(): void {
  // Ensure data directory exists before opening the database file — a fresh
  // install has no data/ yet and getDb() would fail to create the file
  const dataDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const database = getDb();

  // Read and execute schema
  // __dirname is the real source directory under ts-jest, but is rewritten to
  // a virtual path in the bundled Next.js server (see migrations/tracking.ts)
  // — fall back to the project-root layout resolved from process.cwd()
  const schemaCandidates = [
    path.join(__dirname, 'schema.sql'),
    path.join(process.cwd(), 'lib', 'db', 'schema.sql'),
  ];
  const schemaPath =
    schemaCandidates.find((candidate) => fs.existsSync(candidate)) ??
    schemaCandidates[schemaCandidates.length - 1];
  if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, 'utf-8');
    database.exec(schema);
  }

  // Run pending migrations
  // Import runMigrations here to avoid circular dependency
  const { runMigrations } = require('./migrations/runner');
  runMigrations();
}
