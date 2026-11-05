
-- FinClear Database Seed Data
-- Development and testing only

CREATE EXTENSION IF NOT EXISTS pgcrypto;

BEGIN;

-- =========================================
-- 1. SAMPLE USERS
-- =========================================

INSERT INTO users (
    email,
    password_hash,
    role,
    trial_expires_at
)
VALUES
(
    'trial@finclear.test',
    crypt('DemoOnly123!', gen_salt('bf')),
    'trial',
    NOW() + INTERVAL '14 days'
),
(
    'premium@finclear.test',
    crypt('DemoOnly123!', gen_salt('bf')),
    'premium',
    NULL
),
(
    'guest@finclear.test',
    NULL,
    'guest',
    NULL
)
ON CONFLICT (email) DO NOTHING;


-- =========================================
-- 2. SAMPLE CATEGORIES
-- =========================================

INSERT INTO categories (
    user_id,
    name,
    category_type
)
SELECT
    u.id,
    cat.name,
    cat.category_type
FROM users AS u
CROSS JOIN (
    VALUES
        ('Salary', 'income'),
        ('Groceries', 'expense'),
        ('Transportation', 'expense'),
        ('Entertainment', 'expense'),
        ('Rent', 'expense')
) AS cat(name, category_type)
WHERE u.email IN (
    'trial@finclear.test',
    'premium@finclear.test',
    'guest@finclear.test'
)
ON CONFLICT (user_id, name) DO NOTHING;


-- =========================================
-- 3. SAMPLE BANK CONNECTIONS
-- =========================================

INSERT INTO bank_connections (
    user_id,
    provider,
    provider_item_id,
    institution_name
)
SELECT
    id,
    'demo',
    'demo-item-trial',
    'FinClear Demo Bank'
FROM users
WHERE email = 'trial@finclear.test'
ON CONFLICT (provider, provider_item_id) DO NOTHING;

INSERT INTO bank_connections (
    user_id,
    provider,
    provider_item_id,
    institution_name
)
SELECT
    id,
    'demo',
    'demo-item-premium',
    'FinClear Demo Bank'
FROM users
WHERE email = 'premium@finclear.test'
ON CONFLICT (provider, provider_item_id) DO NOTHING;


-- =========================================
-- 4. SAMPLE ACCOUNTS
-- =========================================

INSERT INTO accounts (
    user_id,
    bank_connection_id,
    provider_account_id,
    account_name,
    account_type,
    current_balance
)
SELECT
    u.id,
    bc.id,
    'demo-account-trial',
    'Everyday Chequing',
    'checking',
    4250.00
FROM users u
JOIN bank_connections bc
    ON bc.user_id = u.id
    AND bc.provider_item_id = 'demo-item-trial'
WHERE u.email = 'trial@finclear.test'
ON CONFLICT (provider_account_id) DO NOTHING;

INSERT INTO accounts (
    user_id,
    bank_connection_id,
    provider_account_id,
    account_name,
    account_type,
    current_balance
)
SELECT
    u.id,
    bc.id,
    'demo-account-premium',
    'Business Chequing',
    'checking',
    15620.00
FROM users u
JOIN bank_connections bc
    ON bc.user_id = u.id
    AND bc.provider_item_id = 'demo-item-premium'
WHERE u.email = 'premium@finclear.test'
ON CONFLICT (provider_account_id) DO NOTHING;

INSERT INTO accounts (
    user_id,
    provider_account_id,
    account_name,
    account_type,
    current_balance
)
SELECT
    id,
    'demo-account-guest',
    'Guest Sample Account',
    'cash',
    1000.00
FROM users
WHERE email = 'guest@finclear.test'
ON CONFLICT (provider_account_id) DO NOTHING;


-- =========================================
-- 5. SAMPLE BUDGETS
-- =========================================

INSERT INTO budgets (
    user_id,
    name,
    period_start,
    period_end,
    total_limit
)
SELECT
    id,
    'Monthly Budget',
    DATE_TRUNC('month', CURRENT_DATE)::date,
    (
        DATE_TRUNC('month', CURRENT_DATE)
        + INTERVAL '1 month - 1 day'
    )::date,
    1400.00
FROM users
WHERE email = 'trial@finclear.test'
ON CONFLICT (user_id, period_start, period_end)
DO NOTHING;

INSERT INTO budgets (
    user_id,
    name,
    period_start,
    period_end,
    total_limit
)
SELECT
    id,
    'Monthly Budget',
    DATE_TRUNC('month', CURRENT_DATE)::date,
    (
        DATE_TRUNC('month', CURRENT_DATE)
        + INTERVAL '1 month - 1 day'
    )::date,
    3000.00
FROM users
WHERE email = 'premium@finclear.test'
ON CONFLICT (user_id, period_start, period_end)
DO NOTHING;


-- =========================================
-- 6. SAMPLE BUDGET ALLOCATIONS
-- =========================================

INSERT INTO budget_allocations (
    user_id,
    budget_id,
    category_id,
    amount_limit
)
SELECT
    u.id,
    b.id,
    c.id,
    limits.amount_limit
FROM users u
JOIN budgets b
    ON b.user_id = u.id
JOIN (
    VALUES
        ('Groceries', 500.00::numeric),
        ('Transportation', 300.00::numeric),
        ('Entertainment', 200.00::numeric)
) AS limits(category_name, amount_limit)
    ON TRUE
JOIN categories c
    ON c.user_id = u.id
    AND c.name = limits.category_name
WHERE u.email = 'trial@finclear.test'
    AND b.period_start =
        DATE_TRUNC('month', CURRENT_DATE)::date
ON CONFLICT (budget_id, category_id)
DO NOTHING;


-- =========================================
-- 7. SAMPLE TRANSACTIONS
-- =========================================

INSERT INTO transactions (
    user_id,
    account_id,
    category_id,
    provider_transaction_id,
    description,
    amount,
    posted_on
)
SELECT
    u.id,
    a.id,
    c.id,
    'demo-transaction-groceries',
    'Weekly groceries',
    -87.45,
    CURRENT_DATE
FROM users u
JOIN accounts a
    ON a.user_id = u.id
    AND a.provider_account_id = 'demo-account-trial'
JOIN categories c
    ON c.user_id = u.id
    AND c.name = 'Groceries'
WHERE u.email = 'trial@finclear.test'
ON CONFLICT (account_id, provider_transaction_id)
DO NOTHING;

INSERT INTO transactions (
    user_id,
    account_id,
    category_id,
    provider_transaction_id,
    description,
    amount,
    posted_on
)
SELECT
    u.id,
    a.id,
    c.id,
    'demo-transaction-salary',
    'Paycheque',
    2200.00,
    CURRENT_DATE
FROM users u
JOIN accounts a
    ON a.user_id = u.id
    AND a.provider_account_id = 'demo-account-trial'
JOIN categories c
    ON c.user_id = u.id
    AND c.name = 'Salary'
WHERE u.email = 'trial@finclear.test'
ON CONFLICT (account_id, provider_transaction_id)
DO NOTHING;

COMMIT;
