-- Migration: Add System-Level User Role
-- Description:
--   1. Add `role` (ADMIN / MEMBER / VIEWER) to users
--   2. Bootstrap roles for existing users:
--      the earliest registered user becomes ADMIN, everyone else MEMBER
-- Requirements:
--   - Must run inside the runner-managed transaction (no BEGIN/COMMIT in this file)
--   - users is NOT rebuilt: it is referenced by FKs with ON DELETE CASCADE from
--     projects / project_members / issues / issue_comments / issue_audit_logs /
--     notifications, so a DROP/RENAME rebuild would cascade-delete business data.
--     Enum validity is enforced by the application layer (Zod + services).
--   - role is NOT NULL; every row gets an explicit value (no NULL survives)
--   - Idempotent-safe: tracked by _migrations; statements are re-runnable

-- Step 1: Add the column with MEMBER as the backfill default
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'MEMBER';

-- Step 2: Promote the earliest registered user to ADMIN.
-- The system has no historical admin flag, so the default strategy from the
-- task applies: first existing account -> ADMIN, remaining users -> MEMBER.
-- rowid is a deterministic tie-breaker for identical created_at values.
UPDATE users
SET role = 'ADMIN'
WHERE id = (
  SELECT id FROM users ORDER BY created_at ASC, rowid ASC LIMIT 1
);

-- Verification (manual):
-- SELECT role, COUNT(*) FROM users GROUP BY role;      -- no NULL rows
-- SELECT COUNT(*) FROM users WHERE role = 'ADMIN';     -- exactly one bootstrap admin
