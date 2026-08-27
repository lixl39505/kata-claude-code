-- Migration: Remove OTHER closeReason Values
-- Description:
--   OTHER is no longer a legal closeReason. Any historical rows that still
--   carry it are migrated to NOT_PLANNED (default per spec).
-- Requirements:
--   - Must run inside the runner-managed transaction (no BEGIN/COMMIT in this file)
--   - After the migration no row may have close_reason = 'OTHER'
--   - Re-runnable: the UPDATE simply matches nothing once applied

UPDATE issues
SET close_reason = 'NOT_PLANNED'
WHERE close_reason = 'OTHER';

-- Verification (manual):
-- SELECT COUNT(*) FROM issues WHERE close_reason = 'OTHER';  -- must be 0
