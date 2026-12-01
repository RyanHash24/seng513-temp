const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Pool } = require('pg');
const { createApp } = require('./server');
const { hashPassword } = require('./auth');
const { enforceBankAccountLimit } = require('./entitlements');

const database = process.env.ACCOUNT_ACCESS_TEST_DATABASE;
test('onboarding choices and bank account limits against PostgreSQL', { skip: !database }, async t => {
  assert.match(database, /^finclear_auth_test_[a-z0-9_]+$/);
  const pool = new Pool({ database });
  const users = [];
  const links = [];
  const origin = 'http://localhost:5173';
  const password = 'Onboarding-test-only!2026';
  const passwordHash = await hashPassword(password);
  const server = createApp(pool, { secret: 'onboarding-only-test-secret-at-least-32-bytes', origins: [origin], sandboxPlans: true,
    mailer: async (email, purpose, link) => links.push({ email, purpose, link }) }, { env: 'sandbox' }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    try {
      for (const id of users) {
        for (const table of ['accounts','bank_connections','notification_preferences','user_registration_consents','user_settings','auth_tokens'])
          await pool.query(`DELETE FROM ${table} WHERE user_id=$1`, [id]);
        await pool.query('DELETE FROM users WHERE id=$1', [id]);
      }
    } finally { await pool.end(); }
  });
  const base = `http://127.0.0.1:${server.address().port}/api/auth/`;
  const request = (path, body, cookie) => fetch(base + path, { method: body ? 'POST' : 'GET',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const cookieOf = response => response.headers.getSetCookie()[0].split(';')[0];
  async function user(role = 'free') {
    const id = randomUUID(), email = id + '@example.invalid'; users.push(id);
    await pool.query(`INSERT INTO users(id,first_name,email,password_hash,access_role,email_verified_at,trial_ends_at)
      VALUES($1,'Onboarding',$2,$3,$4,now(),CASE WHEN $4='trial' THEN now()+interval '14 days' END)`, [id, email, passwordHash, role]);
    const cookie = cookieOf(await request('login', { email, password }));
    return { id, email, cookie };
  }
  const choose = (actor, role) => request('onboarding-plan', { role, userId: actor.id }, actor.cookie);

  await t.test('signup starts on Free, requires verification, and persists the explicit Free choice', async () => {
    const email = randomUUID() + '@example.invalid';
    const signup = await request('signup', { fullName: 'New Free User', email, password, confirmPassword: password, acceptedTerms: true });
    assert.equal(signup.status, 201);
    const created = (await signup.json()).user; users.push(created.id);
    const actor = { ...created, cookie: cookieOf(signup) };
    assert.equal(created.role, 'free'); assert.equal(created.planSelected, false); assert.equal(created.trialEndsAt, null);
    assert.equal((await choose(actor, 'free')).status, 403);
    const link = links.find(link => link.email === email && link.purpose === 'verify');
    const token = new URLSearchParams(new URL(link.link).hash.slice(1)).get('verify');
    assert.equal((await request('verify-email', { token })).status, 204);
    const response = await choose(actor, 'free'); assert.equal(response.status, 200);
    const chosen = (await response.json()).user;
    assert.equal(chosen.role, 'free'); assert.equal(chosen.planSelected, true);
    assert.equal(chosen.permissions.maxBankAccounts, 1); assert.equal(chosen.trialEndsAt, null);
    const login = await request('login', { email, password });
    assert.equal((await (await request('me', undefined, cookieOf(login))).json()).user.planSelected, true);
    assert.equal((await request('onboarding-plan', { role: 'premium', userId: randomUUID() }, actor.cookie)).status, 409);
  });

  await t.test('trial is opt-in, never restarts, and cannot be resumed after expiry', async () => {
    const actor = await user();
    const response = await choose(actor, 'trial'); assert.equal(response.status, 200);
    const chosen = (await response.json()).user;
    assert.equal(chosen.role, 'trial'); assert.equal(chosen.permissions.maxBankAccounts, null);
    assert.ok(Math.abs(Date.parse(chosen.trialEndsAt) - Date.now() - 14 * 86400000) < 5000);
    assert.equal((await choose(actor, 'free')).status, 200);
    assert.equal((await (await choose(actor, 'trial')).json()).user.trialEndsAt, chosen.trialEndsAt);
    await pool.query("UPDATE users SET trial_ends_at=now()-interval '1 second' WHERE id=$1", [actor.id]);
    assert.equal((await choose(actor, 'trial')).status, 409);
    assert.equal((await (await request('me', undefined, actor.cookie)).json()).user.role, 'free');
  });

  await t.test('Premium onboarding uses the existing Sandbox override without inventing a subscription', async () => {
    const actor = await user();
    const response = await choose(actor, 'premium'); assert.equal(response.status, 200);
    assert.equal((await response.json()).user.role, 'premium');
    const { rows: [row] } = await pool.query('SELECT access_role,sandbox_plan_role FROM users WHERE id=$1', [actor.id]);
    assert.equal(row.access_role, 'free'); assert.equal(row.sandbox_plan_role, 'premium');
    await pool.query("UPDATE users SET sandbox_plan_role=NULL WHERE id=$1", [actor.id]);
    const normal = createApp(pool, { secret: 'onboarding-only-test-secret-at-least-32-bytes', origins: [origin] }, { env: 'sandbox' }).listen(0, '127.0.0.1');
    await new Promise(resolve => normal.once('listening', resolve));
    try {
      const blocked = await fetch(`http://127.0.0.1:${normal.address().port}/api/auth/onboarding-plan`, {
        method: 'POST', headers: { Origin: origin, Cookie: actor.cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: actor.id, role: 'premium' }) });
      assert.equal(blocked.status, 403);
      assert.match((await blocked.json()).error, /checkout is not available/);
    } finally { await new Promise(resolve => { normal.close(resolve); normal.closeAllConnections(); }); }
  });

  await t.test('two empty bank connections do not consume slots; simultaneous account imports allow one winner', async () => {
    const actor = await user();
    const connections = [];
    for (const name of ['First bank', 'Second bank']) {
      const { rows: [row] } = await pool.query("INSERT INTO bank_connections(user_id,institution_name,plaid_environment) VALUES($1,$2,'sandbox') RETURNING id", [actor.id, name]);
      connections.push(row.id);
    }
    const importAccount = async connectionId => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await enforceBankAccountLimit(client, actor.id, 'sandbox', connectionId, ['selected']);
        await client.query(`INSERT INTO accounts(user_id,connection_id,name,account_type,source,provider_account_id)
          VALUES($1,$2,'Selected account','chequing','plaid','selected')`, [actor.id, connectionId]);
        await client.query('COMMIT');
        return connectionId;
      } catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    };
    const results = await Promise.allSettled(connections.map(importAccount));
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.find(result => result.status === 'rejected').reason.status, 403);
    const winner = results.find(result => result.status === 'fulfilled').value;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await enforceBankAccountLimit(client, actor.id, 'sandbox', winner, ['selected']);
      await assert.rejects(enforceBankAccountLimit(client, actor.id, 'sandbox', winner, ['selected', 'extra']), { status: 403 });
      const { rows: [count] } = await client.query('SELECT count(*) FROM accounts WHERE user_id=$1', [actor.id]);
      assert.equal(Number(count.count), 1);
      await client.query('ROLLBACK');
    } finally { client.release(); }
  });

  await t.test('Trial and Premium permit multiple accounts while the server rejects an unverified owner', async () => {
    for (const role of ['trial','premium']) {
      const actor = await user(role), client = await pool.connect();
      try {
        await client.query('BEGIN');
        await enforceBankAccountLimit(client, actor.id, 'sandbox', null, ['one','two','three']);
        await client.query('ROLLBACK');
        await pool.query('UPDATE users SET email_verified_at=NULL WHERE id=$1', [actor.id]);
        await client.query('BEGIN');
        await assert.rejects(enforceBankAccountLimit(client, actor.id, 'sandbox', null, ['one']), { status: 403 });
        await client.query('ROLLBACK');
      } finally { client.release(); }
    }
  });
});
