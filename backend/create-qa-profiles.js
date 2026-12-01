// Run explicitly inside the development Sandbox backend. Every run creates new users.
const { randomBytes, randomUUID } = require('node:crypto');
const { Pool } = require('pg');
const { hashPassword } = require('./auth');
const { transaction } = require('./account-flows');
const { tokenCipher } = require('./plaid');

async function preparePremium(client, owner, month) {
  const connection = randomUUID(), credit = randomUUID(), checking = randomUUID();
  await client.query(`INSERT INTO bank_connections(id,user_id,institution_name,provider,provider_item_id,plaid_environment,status)
    VALUES($1::uuid,$2,'QA Bank (saved sample)','plaid',$1::uuid::text,'sandbox','reconnect_required')`, [connection, owner]);
  // Stored history exercises the normal reads. This fixture has no real bank access token.
  const cipher = tokenCipher(process.env.PLAID_TOKEN_ENCRYPTION_KEY);
  await client.query('INSERT INTO plaid_item_secrets(connection_id,encrypted_token) VALUES($1,$2)',
    [connection, cipher.encrypt('offline-qa-fixture', owner + ':' + connection)]);
  for (const [id, name, type, mask, balance] of [[credit,'QA Credit Card','credit_card','3333',500],[checking,'QA Chequing','chequing','0000',2000]])
    await client.query(`INSERT INTO accounts(id,user_id,connection_id,name,account_type,source,provider_account_id,mask,current_balance,currency)
      VALUES($1::uuid,$2,$3,$4,$5,'plaid',$1::uuid::text,$6,$7,'CAD')`, [id,owner,connection,name,type,mask,balance]);
  for (const [id, day, amount, name, category] of [[credit,'19',-500,'QA Shoes','GENERAL_MERCHANDISE_CLOTHING_AND_ACCESSORIES'],
    [checking,'20',-75,'QA Groceries','FOOD_AND_DRINK_GROCERIES']])
    await client.query(`INSERT INTO transactions(user_id,account_id,booked_on,amount,kind,description,merchant_name,provider_category,provider_transaction_id,provider_synced_at)
      VALUES($1,$2,$3,$4,'expense',$5,$5,$6,$7,now())`, [owner,id,month+'-'+day,amount,name,category,randomUUID()]);
  const categories = [{id:1,name:'Shopping',allocation:240000,targets:[{name:'Clothing & shoes',cents:240000}]},
    {id:2,name:'Food & drink',allocation:120000,targets:[{name:'Groceries',cents:120000}]}];
  await client.query(`INSERT INTO monthly_budget_plans(user_id,environment,revision,starts_on,limit_cents,categories,account_ids)
    VALUES($1,'sandbox',1,$2,360000,$3,$4)`, [owner,month+'-20',JSON.stringify(categories),[credit,checking]]);
}

async function main() {
  if (process.env.NODE_ENV !== 'development' || process.env.PLAID_ENV !== 'sandbox')
    throw new Error('Run this command in a development Plaid Sandbox backend.');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone:'America/Edmonton', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
  const [year, month, day] = today.split('-').map(Number);
  const period = new Date(Date.UTC(year, month - (day >= 20 ? 1 : 2), 1)).toISOString().slice(0,7);
  const suffix = randomBytes(4).toString('hex');
  const pool = new Pool();
  try {
    const profiles = await transaction(pool, async client => {
      const result = [];
      for (const role of ['free','trial','premium']) {
        const email = 'qa-' + role + '-' + suffix + '@example.invalid';
        const password = randomBytes(15).toString('base64url') + '!';
        const { rows: [user] } = await client.query(`INSERT INTO users(first_name,email,password_hash,access_role,email_verified_at,trial_ends_at)
          VALUES($1,$2,$3,$4,now(),CASE WHEN $4='trial' THEN now()+interval '14 days' END) RETURNING id`,
          ['QA ' + role,email,await hashPassword(password),role]);
        await client.query('INSERT INTO user_settings(user_id) VALUES($1)', [user.id]);
        if (role === 'premium') await preparePremium(client, user.id, period);
        result.push({ role, email, password });
      }
      return result;
    });
    process.stdout.write(JSON.stringify({ month: period, profiles }, null, 2) + '\n');
  } finally { await pool.end(); }
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
