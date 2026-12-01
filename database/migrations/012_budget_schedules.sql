\set ON_ERROR_STOP on
BEGIN;
-- Each revision retains the complete schedule. Older revisions and reports remain immutable.
ALTER TABLE monthly_budget_plans ADD COLUMN IF NOT EXISTS schedule_state jsonb
  CHECK (schedule_state IS NULL OR jsonb_typeof(schedule_state) = 'array');
ALTER TABLE monthly_budget_plans ADD COLUMN IF NOT EXISTS schedule_action jsonb;
COMMIT;
