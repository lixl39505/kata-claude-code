/**
 * Server startup hook (Next.js instrumentation).
 *
 * Runs once per server instance before it starts handling requests:
 * 1. initialize the database (schema + pending migrations)
 * 2. ensure the protected bootstrap admin exists (idempotent)
 *
 * Dynamic imports keep the native better-sqlite3 binding out of any
 * client-side bundle graph.
 */

export async function register(): Promise<void> {
  const { getDb, initializeDatabase } = await import('@/lib/db');
  const { ensureBootstrapAdmin } = await import('@/lib/db/bootstrap');

  initializeDatabase();
  await ensureBootstrapAdmin(getDb());
}
