-- Migration: User Administration Support
-- Description:
--   1. Add `deleted_at` to users (soft delete marker)
--   2. Rebuild issue_audit_logs with the user-administration actions:
--      USER_CREATED / USER_DELETED / USER_PASSWORD_RESET / USER_PASSWORD_CHANGED
-- Requirements:
--   - Must run inside the runner-managed transaction (no BEGIN/COMMIT in this file)
--   - users is NOT rebuilt (FK CASCADE children; same reasoning as 009 / 012):
--     deleted_at is a nullable column added via ALTER, NULL = active user
--   - Soft delete exists because physical deletion would cascade-destroy
--     business history: issues.created_by_id, issue_comments.author_id and
--     issue_audit_logs.actor_id all reference users ON DELETE CASCADE
--   - issue_audit_logs has no referencing tables, so the rename/copy/drop
--     rebuild pattern is safe (same approach as 011 / 012)
--   - Existing rows are preserved
--   - Idempotent-safe: tracked by _migrations; statements are re-runnable

-- Step 1: Soft-delete marker on users
ALTER TABLE users ADD COLUMN deleted_at TEXT;

-- Step 2: Rebuild issue_audit_logs with the user-administration actions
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
  -- Target user of system-level user actions. Deliberately NOT a foreign
  -- key: audit history must survive even if the target row were ever
  -- physically removed.
  target_user_id TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE,
  CHECK (action IN (
    'ISSUE_CREATED',
    'ISSUE_STATUS_CHANGED',
    'ISSUE_ASSIGNEE_CHANGED',
    'ISSUE_PRIORITY_CHANGED',
    'ISSUE_TITLE_CHANGED',
    'ISSUE_DESCRIPTION_CHANGED',
    'PROJECT_MEMBER_ADDED',
    'PROJECT_MEMBER_REMOVED',
    'ISSUE_COMMENT_DELETED',
    'PROJECT_ARCHIVED',
    'USER_ROLE_CHANGED',
    'USER_CREATED',
    'USER_DELETED',
    'USER_PASSWORD_RESET',
    'USER_PASSWORD_CHANGED'
  ))
);

-- Move the current table (any shape) aside and recreate the final shape
ALTER TABLE issue_audit_logs RENAME TO issue_audit_logs_user_admin_tmp;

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
  -- Target user of system-level user actions. Deliberately NOT a foreign
  -- key: audit history must survive even if the target row were ever
  -- physically removed.
  target_user_id TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE,
  CHECK (action IN (
    'ISSUE_CREATED',
    'ISSUE_STATUS_CHANGED',
    'ISSUE_ASSIGNEE_CHANGED',
    'ISSUE_PRIORITY_CHANGED',
    'ISSUE_TITLE_CHANGED',
    'ISSUE_DESCRIPTION_CHANGED',
    'PROJECT_MEMBER_ADDED',
    'PROJECT_MEMBER_REMOVED',
    'ISSUE_COMMENT_DELETED',
    'PROJECT_ARCHIVED',
    'USER_ROLE_CHANGED',
    'USER_CREATED',
    'USER_DELETED',
    'USER_PASSWORD_RESET',
    'USER_PASSWORD_CHANGED'
  ))
);

-- Column lists are explicit: legacy shapes simply NULL the new metadata
INSERT INTO issue_audit_logs (
  id, issue_id, project_id, actor_id, action,
  from_status, to_status, from_assignee_id, to_assignee_id,
  from_role, to_role, from_priority, to_priority, target_user_id, created_at
)
SELECT
  id, issue_id, project_id, actor_id, action,
  from_status, to_status, from_assignee_id, to_assignee_id,
  from_role, to_role, from_priority, to_priority, NULL, created_at
FROM issue_audit_logs_user_admin_tmp;

DROP TABLE issue_audit_logs_user_admin_tmp;

-- Recreate indexes (indexes were dropped together with the tmp table)
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_issue_id ON issue_audit_logs(issue_id);
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_project_id ON issue_audit_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_created_at ON issue_audit_logs(created_at);

-- Verification (manual):
-- SELECT COUNT(*) FROM users WHERE deleted_at IS NOT NULL;  -- 0 (no soft-deleted users yet)
