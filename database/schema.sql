
-- FinClear Database Schema
-- SENG 513 Group Project
-- PostgreSQL 15

BEGIN;

-- =========================================
-- 1. USERS
-- =========================================

CREATE TABLE IF NOT EXISTS users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    email TEXT NOT NULL UNIQUE,
    password_hash TEXT,

    role TEXT NOT NULL DEFAULT 'trial'
        CHECK (role IN ('guest', 'trial', 'premium')),

    trial_expires_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT users_email_nonempty
        CHECK (LENGTH(TRIM(email)) > 3)
);


-- =========================================
-- 2. BANK_CONNECTIONS
-- =========================================

CREATE TABLE IF NOT EXISTS bank_connections (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    provider TEXT NOT NULL DEFAULT 'plaid',

    provider_item_id TEXT,

    institution_name TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN (
            'active',
            'error',
            'disconnected'
        )),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (provider, provider_item_id),
    UNIQUE (id, user_id)
);


-- =========================================
-- 3. ACCOUNTS
-- =========================================

CREATE TABLE IF NOT EXISTS accounts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    bank_connection_id BIGINT,

    provider_account_id TEXT UNIQUE,

    account_name TEXT NOT NULL,

    account_type TEXT NOT NULL
        CHECK (account_type IN (
            'checking',
            'savings',
            'credit',
            'cash',
            'other'
        )),

    currency_code CHAR(3) NOT NULL DEFAULT 'CAD',

    current_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (id, user_id),

    FOREIGN KEY (bank_connection_id, user_id)
        REFERENCES bank_connections(id, user_id)
        ON DELETE RESTRICT
);


-- =========================================
-- 4. CATEGORIES
-- =========================================

CREATE TABLE IF NOT EXISTS categories (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    parent_id BIGINT,

    name TEXT NOT NULL,

    category_type TEXT NOT NULL
        CHECK (category_type IN (
            'income',
            'expense'
        )),

    UNIQUE (user_id, name),
    UNIQUE (id, user_id),

    FOREIGN KEY (parent_id, user_id)
        REFERENCES categories(id, user_id)
        ON DELETE RESTRICT,

    CONSTRAINT categories_not_own_parent
        CHECK (parent_id IS NULL OR parent_id <> id)
);


-- =========================================
-- 5. TRANSACTIONS
-- =========================================

CREATE TABLE IF NOT EXISTS transactions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    account_id BIGINT NOT NULL,

    category_id BIGINT,

    provider_transaction_id TEXT,

    description TEXT NOT NULL,

    -- Positive = income, negative = expense
    amount NUMERIC(14, 2) NOT NULL,

    currency_code CHAR(3) NOT NULL DEFAULT 'CAD',

    posted_on DATE NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (account_id, provider_transaction_id),

    FOREIGN KEY (account_id, user_id)
        REFERENCES accounts(id, user_id)
        ON DELETE CASCADE,

    FOREIGN KEY (category_id, user_id)
        REFERENCES categories(id, user_id)
        ON DELETE RESTRICT
);


-- =========================================
-- 6. BUDGETS
-- =========================================

CREATE TABLE IF NOT EXISTS budgets (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    name TEXT NOT NULL DEFAULT 'Monthly Budget',

    period_start DATE NOT NULL,
    period_end DATE NOT NULL,

    total_limit NUMERIC(14, 2) NOT NULL
        CHECK (total_limit >= 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (user_id, period_start, period_end),
    UNIQUE (id, user_id),

    CHECK (period_end >= period_start)
);


-- =========================================
-- 7. BUDGET_ALLOCATIONS
-- =========================================

CREATE TABLE IF NOT EXISTS budget_allocations (
    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    budget_id BIGINT NOT NULL,

    category_id BIGINT NOT NULL,

    amount_limit NUMERIC(14, 2) NOT NULL
        CHECK (amount_limit >= 0),

    PRIMARY KEY (budget_id, category_id),

    FOREIGN KEY (budget_id, user_id)
        REFERENCES budgets(id, user_id)
        ON DELETE CASCADE,

    FOREIGN KEY (category_id, user_id)
        REFERENCES categories(id, user_id)
        ON DELETE RESTRICT
);


-- =========================================
-- INDEXES
-- =========================================

CREATE INDEX IF NOT EXISTS idx_bank_connections_user
    ON bank_connections(user_id);

CREATE INDEX IF NOT EXISTS idx_accounts_user
    ON accounts(user_id);

CREATE INDEX IF NOT EXISTS idx_categories_user
    ON categories(user_id);

CREATE INDEX IF NOT EXISTS idx_transactions_account_date
    ON transactions(account_id, posted_on DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date
    ON transactions(user_id, posted_on DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_category
    ON transactions(category_id);

CREATE INDEX IF NOT EXISTS idx_budgets_user_start
    ON budgets(user_id, period_start);

CREATE INDEX IF NOT EXISTS idx_budget_allocations_category
    ON budget_allocations(category_id);

COMMIT;
