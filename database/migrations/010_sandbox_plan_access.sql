\set ON_ERROR_STOP on
BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS sandbox_plan_role text
  CHECK (sandbox_plan_role IN ('free', 'premium'));
COMMIT;
