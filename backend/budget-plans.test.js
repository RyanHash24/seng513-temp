const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Pool } = require('pg');
const { createApp } = require('./server');
const { hashPassword } = require('./auth');
const { validatedPlan } = require('./budget-plans');

const plan = { start: '2026-11-19', budget: 50000, accountIds: [],
  categories: [{ id: 4, name: 'Shopping', allocation: 50000, targets: [{ name: 'Shoes', cents: 50000 }] }] };

test('plan validation uses integer cents at both allocation levels and accepts category-only allocations', () => {
  assert.deepEqual(validatedPlan(plan), plan);
  for (const budget of [49999, 50001, 0, 50000.1, '50000', Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => validatedPlan({ ...plan, budget }));
  for (const start of ['0000-01-01', '2026-02-29', '2026-11-31'])
    assert.throws(() => validatedPlan({ ...plan, start }));
  assert.doesNotThrow(() => validatedPlan({ ...plan, start: '2028-02-29' }));
  for (const cents of [-1, 49999, 50001, 50000.1])
    assert.throws(() => validatedPlan({ ...plan, categories: [{ ...plan.categories[0], targets: [{ name: 'Shoes', cents }] }] }));
  assert.throws(() => validatedPlan({ ...plan, categories: [plan.categories[0], { id: 5, name: ' shopping', allocation: 0 }] }));
  assert.deepEqual(validatedPlan({ ...plan, categories: [{ ...plan.categories[0], targets: undefined, subcategory: 'Shoes' }] }), plan);
  assert.doesNotThrow(() => validatedPlan({ ...plan, categories: [{ ...plan.categories[0], targets: [] }] }));
});

const database = process.env.ACCOUNT_ACCESS_TEST_DATABASE;
test('verified users save, replace and synchronize their own budget through the HTTP API', { skip: !database }, async t => {
  assert.match(database, /^finclear_auth_test_[a-z0-9_]+$/);
  const pool = new Pool({ database });
  const origin = 'http://localhost:5173';
  const server = createApp(pool, { secret: 'budget-plan-integration-tests-only-secret', origins: [origin] }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    await pool.end();
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const password = 'Budget-test-fixture!2026';
  const passwordHash = await hashPassword(password);
  async function login(email) {
    const response = await fetch(base + '/auth/login', { method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    assert.equal(response.status, 200);
    return response.headers.getSetCookie()[0].split(';')[0];
  }
  async function user(role, verified = true) {
    const id = randomUUID(), email = id + '@example.com';
    await pool.query(`INSERT INTO users(id,first_name,email,password_hash,access_role,email_verified_at)
      VALUES($1,'Budget',$2,$3,$4,CASE WHEN $5 THEN now() END)`, [id, email, passwordHash, role, verified]);
    return { id, email, cookie: await login(email) };
  }
  async function account(userId, environment) {
    const { rows: [connection] } = await pool.query(`INSERT INTO bank_connections(user_id,institution_name,plaid_environment)
      VALUES($1,'Test bank',$2) RETURNING id`, [userId, environment]);
    const { rows: [account] } = await pool.query(`INSERT INTO accounts(user_id,connection_id,name,account_type,source,provider_account_id)
      VALUES($1,$2,'Test card','credit_card','plaid','card') RETURNING id`, [userId, connection.id]);
    return account.id;
  }
  const owner = await user('premium'), second = await user('free'), unverified = await user('free', false);
  const mobile = { ...owner, cookie: await login(owner.email) };
  const owned = await account(owner.id, 'sandbox'), foreign = await account(second.id, 'sandbox'), live = await account(owner.id, 'production');
  function request(actor, body, headers) {
    return fetch(base + '/budget-plan', { method: body ? 'PUT' : 'GET', headers: {
      Cookie: actor.cookie, 'X-FinClear-User': actor.id, 'Content-Type': 'application/json', Origin: origin, ...headers,
    }, body: body ? JSON.stringify(body) : undefined });
  }
  const save = (actor, revision, value) => request(actor, { revision, environment: 'sandbox', plan: value });
  const read = async actor => (await request(actor)).json();
  await t.test('owner, verification, origin and environment are enforced before saving', async () => {
    assert.equal((await request(owner, undefined, { Cookie: '' })).status, 401);
    assert.equal((await request(unverified)).status, 403);
    assert.equal((await request(owner, undefined, { 'X-FinClear-User': second.id })).status, 409);
    assert.equal((await request(owner, { revision: 0, environment: 'production', plan })).status, 409);
    assert.equal((await request(owner, { revision: 0, environment: 'sandbox', plan }, { Origin: 'https://other.example' })).status, 403);
    for (const id of [live, foreign, randomUUID()]) assert.equal((await save(owner, 0, { ...plan, accountIds: [id] })).status, 422);
    const categories = Array.from({ length: 4 }, (_, id) => ({ id, name: 'Group ' + id, allocation: 12500 }));
    assert.equal((await save(second, 0, { ...plan, categories })).status, 403);
    assert.equal((await read(owner)).revision, 0);
  });
  await t.test('drafts persist independently of the active budget and protect concurrent edits', async () => {
    const editor = { mode: 'create', start: plan.start, budget: '500', accountIds: [],
      categories: [{ id: 1, name: 'Shopping', allocation: '450', targets: [] }] };
    async function draft(actor, draftId, value = editor, method = 'PUT') {
      return fetch(base + '/budget-plan/draft', { method, headers: { Cookie: actor.cookie, 'X-FinClear-User': actor.id,
        Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: 0, environment: 'sandbox', draftId, editor: value }) });
    }
    const first = await draft(owner, null);
    assert.equal(first.status, 200);
    const { draft: saved, plan: active } = await first.json();
    assert.equal(active, null);
    assert.equal((await read(mobile)).draft.id, saved.id);
    assert.equal((await read(second)).draft, undefined);
    assert.equal((await draft(owner, null)).status, 200, 'retry after losing the successful draft response');
    assert.equal((await draft(owner, null, { ...editor, budget: '501' })).status, 409);
    const update = await draft(mobile, saved.id, { ...editor, budget: '' });
    assert.equal(update.status, 200);
    const latest = (await update.json()).draft;
    assert.notEqual(latest.id, saved.id);
    assert.equal((await draft(owner, saved.id, editor, 'DELETE')).status, 409);
    assert.equal((await request(owner, { revision: 0, environment: 'sandbox', draftId: saved.id, plan })).status, 409);
    assert.equal((await read(owner)).revision, 0);
    assert.equal((await draft(owner, latest.id, editor, 'DELETE')).status, 200);
    assert.equal((await read(owner)).draft, undefined);
    const publisher = await user('premium');
    const other = await draft(publisher, null);
    const otherDraft = (await other.json()).draft;
    const published = await request(publisher, { revision: 0, environment: 'sandbox', draftId: otherDraft.id, plan });
    assert.equal(published.status, 200);
    assert.equal((await published.json()).draft, undefined);
  });
  await t.test('create, edit and replacement reject a cent in either direction without modifying the saved revision', async () => {
    for (let revision = 0; revision < 3; revision++) {
      for (const offset of [-1, 1])
        assert.equal((await save(owner, revision, { ...plan, budget: plan.budget + offset })).status, 422);
      assert.equal((await read(mobile)).revision, revision);
      const next = { ...plan, start: ['2026-11-19', '2026-11-20', '2026-12-01'][revision],
        accountIds: revision === 0 ? [] : [owned] };
      const response = await save(owner, revision, next);
      assert.equal(response.status, 200);
      assert.deepEqual(await read(mobile), { environment: 'sandbox', plan: next, revision: revision + 1 });
      assert.equal((await save(owner, revision, next)).status, 200, 'retry after a lost response');
    }
    assert.equal((await read(second)).plan, null);
  });
  await t.test('history and its PDF use the closing revision, selected accounts and exact cycle boundaries', async () => {
    const actor = await user('premium');
    const selected = await account(actor.id, 'sandbox');
    const ignored = await account(actor.id, 'sandbox');
    for (const [revision, limit, saved] of [[1, 80000, '2024-09-01'], [2, 90000, '2024-10-20']])
      await pool.query(`INSERT INTO monthly_budget_plans(user_id,environment,revision,starts_on,limit_cents,categories,account_ids,saved_at)
        VALUES ($1,'sandbox',$2,'2024-09-19',$3,$4,$5,$6)`, [actor.id, revision, limit, JSON.stringify([{ id: 1, name: 'Shopping', allocation: limit }]), [selected], saved]);
    for (const [id, date, amount, kind] of [[selected,'2024-09-18',-25,'expense'],[selected,'2024-09-19',-500,'expense'],
      [selected,'2024-10-18',50,'refund'],[selected,'2024-10-19',-70,'expense'],[ignored,'2024-10-01',-200,'expense']])
      await pool.query(`INSERT INTO transactions(user_id,account_id,booked_on,amount,kind,description,provider_category)
        VALUES ($1,$2,$3,$4,$5,'Fixture purchase','GENERAL_MERCHANDISE_CLOTHING')`,[actor.id,id,date,amount,kind]);
    await pool.query('UPDATE accounts SET archived_at=now() WHERE id=$1', [selected]);
    const get = (actor, path) => fetch(base + path, { headers: { Cookie: actor.cookie, 'X-FinClear-User': actor.id, 'X-Plaid-Environment': 'sandbox' } });
    const history = await (await get(actor, '/budget-plan/history?before=2024-11-01')).json();
    assert.deepEqual(history.cycles[0], { start: '2024-09-19', end: '2024-10-18' });
    const details = await (await get(actor, '/budget-plan/history/2024-10-18')).json();
    assert.deepEqual(details, { ...history.cycles[0], limit: 80000, spent: 45000, categories: [{ name: 'Shopping', limit: 80000, spent: 45000 }] });
    assert.equal((await get(second, '/budget-plan/history/2024-10-18')).status, 404);
    assert.equal((await get(actor, '/budget-plan/history/2024-10-19')).status, 404);
    const pdf = await get(actor, '/reports/monthly?cycleEnd=2024-10-18');
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers.get('Content-Disposition'), /2024-09-19_2024-10-18/);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    assert.equal((await get(second, '/reports/monthly?cycleEnd=2024-10-18')).status, 403);
  });
  await t.test('concurrent edits preserve one winner and the previous revision', async () => {
    const edits = ['2026-12-02', '2026-12-03'].map(start => ({ ...plan, start }));
    const responses = await Promise.all([save(owner, 3, edits[0]), save(mobile, 3, edits[1])]);
    assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
    assert.deepEqual((await read(owner)).plan, edits[responses.findIndex(r => r.status === 200)]);
    const { rowCount } = await pool.query('SELECT revision FROM monthly_budget_plans WHERE user_id=$1', [owner.id]);
    assert.equal(rowCount, 4);
  });
});
