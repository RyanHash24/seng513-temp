\set ON_ERROR_STOP on
BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS plan_selected_at timestamptz;
-- Existing workspaces keep their access; empty accounts can complete the new plan step.
UPDATE users u SET plan_selected_at=now() WHERE plan_selected_at IS NULL AND (
  access_role='premium' OR EXISTS (SELECT 1 FROM bank_connections b WHERE b.user_id=u.id)
  OR EXISTS (SELECT 1 FROM monthly_budget_plans p WHERE p.user_id=u.id));
COMMIT;
