\set ON_ERROR_STOP on
BEGIN;

CREATE TABLE IF NOT EXISTS monthly_budget_drafts (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    environment text NOT NULL CHECK (environment IN ('sandbox','production')),
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    base_revision integer NOT NULL CHECK (base_revision >= 0),
    editor jsonb NOT NULL CHECK (jsonb_typeof(editor) = 'object'),
    saved_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, environment)
);

COMMIT;
