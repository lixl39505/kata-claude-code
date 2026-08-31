-- Migration: Add Issue Priority
-- Description:
--   1. Add `priority` (URGENT / HIGH / MEDIUM / LOW) to issues
--   2. Backfill every existing issue to MEDIUM (the product default)
--   3. Rebuild issue_audit_logs with from_priority / to_priority columns and
--      the ISSUE_PRIORITY_CHANGED action so priority changes are auditable
-- Requirements:
--   - Must run inside the runner-managed transaction (no BEGIN/COMMIT in this file)
--   - issues is NOT rebuilt: it is referenced by FKs with ON DELETE CASCADE from
--     issue_comments / issue_audit_logs / notifications, so a DROP/RENAME rebuild
--     would cascade-delete or orphan business data (same reasoning as 009 for
--     users.role). priority is NOT NULL with DEFAULT 'MEDIUM'; enum validity is
--     enforced by the application layer (issuePrioritySchema + services).
--   - issue_audit_logs has no referencing tables, so the rename/copy/drop
--     rebuild pattern is safe (same approach as 011)
--   - Existing rows are preserved
--   - Idempotent-safe: tracked by _migrations; statements are re-runnable

-- Step 1: Add the column with MEDIUM as the backfill default.
-- ALTER TABLE ADD COLUMN with a non-null default assigns MEDIUM to every
-- existing row in the same statement — no separate UPDATE needed.
ALTER TABLE issues ADD COLUMN priority TEXT NOT NULL DEFAULT 'MEDIUM';

-- Step 2: Rebuild issue_audit_logs with priority-change support
CREATE TABLE IF NOT EXISTS issue_audit_logs (
  id TEXT PRIMARY KEY,
  issue_id TEXT,
  project_id TEXT,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  from_assignee_id TEXT,
  to_assignee_id TEXT,
  from_role TEXT,
  to_role TEXT,
  from_priority TEXT,
  to_priority TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE,
  CHECK (action IN (
    'ISSUE_CREATED',
    'ISSUE_STATUS_CHANGED',
    'ISSUE_ASSIGNEE_CHANGED',
    'ISSUE_TITLE_CHANGED',
    'ISSUE_DESCRIPTION_CHANGED',
    'PROJECT_MEMBER_ADDED',
    'PROJECT_MEMBER_REMOVED',
    'ISSUE_COMMENT_DELETED',
    'PROJECT_ARCHIVED',
    'USER_ROLE_CHANGED',
    'ISSUE_PRIORITY_CHANGED'
  ))
);

-- Move the current table (any shape) aside and recreate the final shape
ALTER TABLE issue_audit_logs RENAME TO issue_audit_logs_priority_tmp;

CREATE TABLE issue_audit_logs (
  id TEXT PRIMARY KEY,
  issue_id TEXT,
  project_id TEXT,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  from_assignee_id TEXT,
  to_assignee_id TEXT,
  from_role TEXT,
  to_role TEXT,
  from_priority TEXT,
  to_priority TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE,
  CHECK (action IN (
    'ISSUE_CREATED',
    'ISSUE_STATUS_CHANGED',
    'ISSUE_ASSIGNEE_CHANGED',
    'ISSUE_TITLE_CHANGED',
    'ISSUE_DESCRIPTION_CHANGED',
    'PROJECT_MEMBER_ADDED',
    'PROJECT_MEMBER_REMOVED',
    'ISSUE_COMMENT_DELETED',
    'PROJECT_ARCHIVED',
    'USER_ROLE_CHANGED',
    'ISSUE_PRIORITY_CHANGED'
  ))
);

-- Column lists are explicit: legacy shapes lack from_priority / to_priority (NULL)
INSERT INTO issue_audit_logs (
  id, issue_id, project_id, actor_id, action,
  from_status, to_status, from_assignee_id, to_assignee_id,
  from_role, to_role, from_priority, to_priority, created_at
)
SELECT
  id, issue_id, project_id, actor_id, action,
  from_status, to_status, from_assignee_id, to_assignee_id,
  from_role, to_role, NULL, NULL, created_at
FROM issue_audit_logs_priority_tmp;

DROP TABLE issue_audit_logs_priority_tmp;

-- Recreate indexes (indexes were dropped together with the tmp table)
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_issue_id ON issue_audit_logs(issue_id);
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_project_id ON issue_audit_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_created_at ON issue_audit_logs(created_at);

-- Verification (manual):
-- SELECT COUNT(*) FROM issues WHERE priority IS NULL;         -- 0
-- SELECT priority, COUNT(*) FROM issues GROUP BY priority;    -- only MEDIUM for pre-migration rows
