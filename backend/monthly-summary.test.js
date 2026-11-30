const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createApp } = require('./server');
const { monthlySummary, monthRange } = require('./monthly-report');

test('monthly screen uses PDF math for purchases, refunds, income, payments and separate currencies', () => {
  const rows = [
    { accountId: 'card', currency: 'CAD', kind: 'expense', cents: '-50000', providerCategory: 'GENERAL_MERCHANDISE_CLOTHING_AND_ACCESSORIES' },
    { accountId: 'card', currency: 'CAD', kind: 'refund', cents: '2500', providerCategory: 'GENERAL_MERCHANDISE_CLOTHING_AND_ACCESSORIES' },
    { accountId: 'checking', currency: 'CAD', kind: 'income', cents: '200000' },
    { accountId: 'checking', currency: 'CAD', kind: 'transfer', cents: '-207800' },
    { accountId: 'card', currency: 'CAD', kind: 'transfer', cents: '207800' },
    { accountId: 'usd', currency: 'USD', kind: 'expense', cents: '-999999999999999999' },
  ];
  const summary = monthlySummary({ rows, accounts: [{ id: 'card', currency: 'CAD' }, { id: 'checking', currency: 'CAD' },
    { id: 'usd', currency: 'USD' }, { id: 'empty', currency: 'EUR' }], budget: {
    cycle: { start: '2024-11-19', end: '2024-12-18' }, asOf: '2024-11-30', budget: 360000, spent: 47500n, accountIds: ['card'],
  } }, monthRange('2024-11'), 'owner', 'sandbox', 'America/Edmonton');
  const cad = summary.currencies.find(total => total.currency === 'CAD');
  assert.equal(cad.purchasesCents, '50000');
  assert.equal(cad.refundsCents, '2500');
  assert.equal(cad.incomeCents, '200000');
  assert.equal(cad.netSpendingCents, '47500');
  assert.equal(cad.netCashFlowCents, '152500');
  assert.equal(cad.categories.reduce((sum, category) => sum + BigInt(category.netSpendingCents), 0n), 47500n);
  assert.equal(summary.currencies.find(total => total.currency === 'USD').netSpendingCents, '999999999999999999');
  assert.equal(summary.currencies.find(total => total.currency === 'EUR').netSpendingCents, '0');
  assert.equal(summary.accounts.find(account => account.id === 'card').transactionCount, 3);
  assert.equal(summary.accounts.find(account => account.id === 'empty').transactionCount, 0);
  assert.equal(summary.budget.start, '2024-11-19');
  assert.equal(summary.budget.spentCents, '47500');
  assert.equal(summary.periodStart, '2024-11-01');
  assert.equal(summary.periodEnd, '2024-11-30');
  assert.equal(summary.through, '2024-11-30');
  assert.equal(summary.transactionCount, 6);
});

test('empty and refund-only months retain meaningful totals without inventing a budget', () => {
  const input = { rows: [], accounts: [], budget: null };
  const empty = monthlySummary(input, monthRange('2024-02'), 'owner', 'sandbox', 'UTC');
  assert.deepEqual(empty.currencies, []);
  assert.equal(empty.transactionCount, 0);
  assert.equal(empty.budget, null);
  const refund = monthlySummary({ ...input, rows: [{ kind: 'refund', currency: 'CAD', cents: '1000' }] }, monthRange('2024-02'), 'owner', 'sandbox', 'UTC');
  assert.equal(refund.currencies[0].netSpendingCents, '-1000');
  assert.equal(refund.currencies[0].netCashFlowCents, '1000');
});

test('monthly reports block Free before reading data and allow Trial and Premium with validated scope', async t => {
  const secret = 'monthly-summary-test-secret-at-least-32-bytes';
  const owner = { id: '10000000-0000-0000-0000-000000000001', first_name: 'Monthly', last_name: 'Owner',
    email: 'owner@example.com', access_role: 'free', email_verified_at: new Date(), session_version: 0 };
  const queries = [];
  let unavailable = false;
  const pool = { query: async (sql, params) => {
    if (sql.includes('FROM users')) return { rows: [owner] };
    queries.push({ sql, params });
    if (unavailable) throw new Error('Database unavailable');
    return { rows: [] };
  } };
  pool.connect = async () => ({ query: pool.query, release() {} });
  const server = createApp(pool, { secret }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const base = `http://127.0.0.1:${server.address().port}/api/reports/monthly`;
  const cookie = 'finclear_auth=' + jwt.sign({ sv: 0 }, secret, { algorithm: 'HS256', subject: owner.id,
    issuer: 'finclear', audience: 'finclear-web', expiresIn: '1m' });
  const headers = { Cookie: cookie, 'X-Plaid-Environment': 'sandbox', 'X-FinClear-User': owner.id };
  assert.equal((await fetch(`${base}/summary?month=2024-02`)).status, 401);
  assert.equal((await fetch(`${base}/summary?month=2024-02`, { headers })).status, 403);
  assert.equal((await fetch(`${base}?month=2024-02`, { headers })).status, 403);
  assert.equal(queries.length, 0, 'Free requests must not read report data');
  owner.access_role = 'trial'; owner.trial_ends_at = new Date(Date.now() + 86400000);
  assert.equal((await fetch(`${base}/summary?month=2024-13`, { headers })).status, 400);
  assert.equal((await fetch(`${base}/summary?month=2024-02&timeZone=invalid`, { headers })).status, 400);
  assert.equal((await fetch(`${base}/summary?month=9999-01`, { headers })).status, 400);
  assert.equal((await fetch(`${base}/summary?month=2024-02`, { headers: { ...headers, 'X-FinClear-User': 'someone-else' } })).status, 409);
  assert.equal((await fetch(`${base}/summary?month=2024-02`, { headers: { ...headers, 'X-Plaid-Environment': 'production' } })).status, 409);
  assert.equal(queries.length, 0);
  const response = await fetch(`${base}/summary?month=2024-02&userId=someone-else`, { headers });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const summary = await response.json();
  assert.equal(summary.userId, owner.id);
  assert.equal(summary.scope, 'personal');
  assert.equal(summary.month, '2024-02');
  assert.equal(summary.periodEnd, '2024-02-29');
  const transactions = queries.find(query => query.sql.includes('FROM transactions'));
  assert.deepEqual(transactions.params, [owner.id, 'sandbox', '2024-02-01', '2024-03-01', 'UTC']);
  assert.match(transactions.sql, /t\.status='posted'/);
  assert.match(transactions.sql, /t\.scope='personal'/);
  assert.match(transactions.sql, /b\.plaid_environment=\$2/);
  assert.equal(queries[0].sql, 'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.equal(queries.at(-1).sql, 'COMMIT');
  owner.access_role = 'free';
  const previousReads = queries.length;
  assert.equal((await fetch(`${base}/summary?month=2024-02`, { headers })).status, 403);
  assert.equal((await fetch(`${base}?month=2024-02`, { headers })).status, 403);
  assert.equal(queries.length, previousReads, 'A downgrade must immediately block report reads');
  owner.access_role = 'premium';
  assert.equal((await fetch(`${base}/summary?month=2024-02`, { headers })).status, 200);
  owner.email_verified_at = null;
  assert.equal((await fetch(`${base}/summary?month=2024-02`, { headers })).status, 403);
  owner.email_verified_at = new Date();
  unavailable = true;
  const failed = await fetch(`${base}/summary?month=2024-02`, { headers });
  assert.equal(failed.status, 503);
  assert.match((await failed.json()).error, /Unable to load your monthly report/);
  assert.equal(queries.at(-1).sql, 'ROLLBACK');
});

const database = process.env.ACCOUNT_ACCESS_TEST_DATABASE;
test('PostgreSQL reporting includes month boundaries and archived history but excludes other owners, environments and pending data', { skip: !database }, async () => {
  assert.match(database, /^finclear_auth_test_[a-z0-9_]+$/);
  const { Pool } = require('pg');
  const { randomUUID } = require('node:crypto');
  const { monthlySummaryHandler, readMonthlyTransactions, summarize } = require('./monthly-report');
  const pool = new Pool({ database });
  const owner = randomUUID();
  const other = randomUUID();
  try {
    for (const userId of [owner, other]) await pool.query(`INSERT INTO users(id,first_name,email,password_hash,access_role,email_verified_at)
      VALUES($1,'Report fixture',$2,repeat('x',64),'free',now())`, [userId, userId + '@example.invalid']);
    async function connection(environment) {
      return (await pool.query(`INSERT INTO bank_connections(user_id,institution_name,provider,plaid_environment)
        VALUES($1,'Report bank','plaid',$2) RETURNING id`, [owner, environment])).rows[0].id;
    }
    const sandbox = await connection('sandbox');
    const production = await connection('production');
    async function account(name, type = 'chequing', options = {}) {
      const id = randomUUID();
      await pool.query(`INSERT INTO accounts(id,user_id,connection_id,name,account_type,source,scope,provider_account_id,currency,archived_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [id, options.owner || owner, options.connection || null, name, type,
        options.connection ? 'plaid' : options.source || 'manual', options.scope || 'personal', options.connection ? id : null,
        options.currency || 'CAD', options.archived ? new Date() : null]);
      return { id, owner: options.owner || owner, currency: options.currency || 'CAD', scope: options.scope || 'personal' };
    }
    const card = await account('Plaid card', 'credit_card', { connection: sandbox });
    const checking = await account('Plaid checking', 'chequing', { connection: sandbox });
    const archived = await account('Archived account', 'savings', { archived: true });
    const empty = await account('No activity');
    const usd = await account('USD account', 'cash', { currency: 'USD' });
    const excluded = [await account('Other user', 'chequing', { owner: other }),
      await account('Production card', 'credit_card', { connection: production }), await account('Investments', 'investment'),
      await account('Business', 'chequing', { scope: 'business' }), await account('Samples', 'cash', { source: 'sample' })];
    async function transaction(account, amount, kind, date = '2024-02-15', status = 'posted') {
      await pool.query(`INSERT INTO transactions(user_id,account_id,currency,amount,kind,booked_on,status,description,scope,provider_category)
        VALUES($1,$2,$3,$4,$5,$6,$7,'Report fixture',$8,'GENERAL_MERCHANDISE_CLOTHING_AND_ACCESSORIES')`,
      [account.owner, account.id, account.currency, amount, kind, date, status, account.scope]);
    }
    await transaction(card, -500, 'expense', '2024-02-01');
    await transaction(checking, -75, 'expense', '2024-02-29');
    await transaction(card, 25, 'refund');
    await transaction(checking, 2000, 'income');
    await transaction(checking, -2078, 'transfer');
    await transaction(card, 2078, 'transfer');
    await transaction(archived, -10, 'expense');
    await transaction(usd, -12.50, 'expense');
    for (const account of excluded) await transaction(account, -999, 'expense');
    await transaction(checking, -999, 'expense', '2024-01-31');
    await transaction(checking, -999, 'expense', '2024-03-01');
    await transaction(checking, -999, 'expense', '2024-02-15', 'pending');
    await transaction(checking, -999, 'expense', '2024-02-15', 'removed');
    const req = { user: { id: owner }, query: { month: '2024-02', timeZone: 'America/Edmonton' },
      get: name => ({ 'X-Plaid-Environment': 'sandbox', 'X-FinClear-User': owner })[name] };
    let result;
    let status = 200;
    const res = { set() {}, status(code) { status = code; return this; }, json(value) { result = value; } };
    await monthlySummaryHandler(pool, 'sandbox')(req, res);
    assert.equal(status, 200, JSON.stringify(result));
    assert.equal(result.transactionCount, 8);
    assert.equal(result.accounts.length, 5);
    assert.equal(result.accounts.find(account => account.id === empty.id).transactionCount, 0);
    assert.equal(result.accounts.find(account => account.id === archived.id).archived, true);
    const cad = result.currencies.find(total => total.currency === 'CAD');
    assert.equal(cad.purchasesCents, '58500');
    assert.equal(cad.refundsCents, '2500');
    assert.equal(cad.netSpendingCents, '56000');
    assert.equal(cad.incomeCents, '200000');
    assert.equal(cad.netCashFlowCents, '144000');
    assert.equal(result.currencies.find(total => total.currency === 'USD').netSpendingCents, '1250');
    const pdfRows = await readMonthlyTransactions(pool, owner, 'sandbox', monthRange('2024-02'), 'America/Edmonton');
    const pdfCad = summarize(pdfRows).get('CAD');
    assert.equal(pdfRows.length, result.transactionCount);
    assert.equal(String(pdfCad.expenses - pdfCad.refunds), cad.netSpendingCents);
    assert.equal(String(pdfCad.income), cad.incomeCents);
  } finally {
    await pool.query('DELETE FROM transactions WHERE user_id=ANY($1::uuid[])', [[owner, other]]);
    await pool.query('DELETE FROM accounts WHERE user_id=ANY($1::uuid[])', [[owner, other]]);
    await pool.query('DELETE FROM bank_connections WHERE user_id=ANY($1::uuid[])', [[owner, other]]);
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[owner, other]]);
    await pool.end();
  }
});
