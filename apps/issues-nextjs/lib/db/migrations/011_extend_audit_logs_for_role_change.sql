-- Migration: Audit Logs Support System-Level Role Changes
-- Description:
--   Rebuild issue_audit_logs so it can record the system-level
--   USER_ROLE_CHANGED action:
--     - project_id becomes nullable (a role change is not project-scoped)
--     - from_role / to_role columns capture the role transition
--     - USER_ROLE_CHANGED added to the action CHECK
-- Requirements:
--   - Must run inside the runner-managed transaction (no BEGIN/COMMIT in this file)
--   - No other table references issue_audit_logs, so the rename/copy/drop
--     rebuild pattern is safe (same approach as 008)
--   - Existing rows are preserved
--   - Tolerates any starting shape (legacy 3-action, post-008 9-action)

-- Final shape (created first when the table does not exist at all so the
-- rename/copy/drop sequence works for every starting state)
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
    'USER_ROLE_CHANGED'
  ))
);

-- Move the current table (any shape) aside and recreate the final shape
ALTER TABLE issue_audit_logs RENAME TO issue_audit_logs_role_tmp;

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
    'USER_ROLE_CHANGED'
  ))
);

-- Column lists are explicit: legacy shapes lack from_role / to_role (NULL)
INSERT INTO issue_audit_logs (
  id, issue_id, project_id, actor_id, action,
  from_status, to_status, from_assignee_id, to_assignee_id,
  from_role, to_role, created_at
)
SELECT
  id, issue_id, project_id, actor_id, action,
  from_status, to_status, from_assignee_id, to_assignee_id,
  NULL, NULL, created_at
FROM issue_audit_logs_role_tmp;

DROP TABLE issue_audit_logs_role_tmp;

-- Recreate indexes (indexes were dropped together with the tmp table)
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_issue_id ON issue_audit_logs(issue_id);
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_project_id ON issue_audit_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_created_at ON issue_audit_logs(created_at);
