-- Migration: Add Project Archived Flag and PROJECT_ARCHIVED Audit Action
-- Description:
--   1. Add `archived` flag to projects
--   2. Rebuild issue_audit_logs to the final shape (nullable issue_id + full action list)
--      Migration 006 was seeded as a baseline and never executed on real databases,
--      so existing tables may still carry the legacy shape (issue_id NOT NULL,
--      3-action CHECK). This rebuild brings every database to the final structure
--      and adds PROJECT_ARCHIVED.
-- Requirements:
--   - Must run inside the runner-managed transaction (no BEGIN/COMMIT in this file)
--   - Must tolerate a missing issue_audit_logs table (fresh/partial databases)
--   - Must preserve existing audit rows

-- Step 1: Add archived flag to projects
ALTER TABLE projects ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;

-- Step 2: Rebuild issue_audit_logs with the final shape
-- Create the final-shape table when it does not exist at all, so the
-- rename/copy/drop sequence below works for every starting state.
CREATE TABLE IF NOT EXISTS issue_audit_logs (
  id TEXT PRIMARY KEY,
  issue_id TEXT,
  project_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  from_assignee_id TEXT,
  to_assignee_id TEXT,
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
    'PROJECT_ARCHIVED'
  ))
);

-- Move the current table (any shape) aside, recreate the final shape, copy rows
ALTER TABLE issue_audit_logs RENAME TO issue_audit_logs_rebuild_tmp;

CREATE TABLE issue_audit_logs (
  id TEXT PRIMARY KEY,
  issue_id TEXT,
  project_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  from_assignee_id TEXT,
  to_assignee_id TEXT,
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
    'PROJECT_ARCHIVED'
  ))
);

-- Column order is identical across legacy and final shapes
INSERT INTO issue_audit_logs SELECT * FROM issue_audit_logs_rebuild_tmp;

DROP TABLE issue_audit_logs_rebuild_tmp;

-- Recreate indexes (indexes were dropped together with the tmp table)
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_issue_id ON issue_audit_logs(issue_id);
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_project_id ON issue_audit_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_issue_audit_logs_created_at ON issue_audit_logs(created_at);
