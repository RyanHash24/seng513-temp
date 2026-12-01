const express = require('express');
const { budgetHistoryHandler, budgetHistoryDetailHandler } = require('./monthly-report');
const { isDeepStrictEqual } = require('node:util');
const { permissions, effectiveRole } = require('./entitlements');
const { validDate, uuid } = require('./budget-spending');
const { budgetStartDateError, todayInTimeZone } = require('./budget-start-date');
const { scheduleFromRow, resolveSchedule, changeSchedule, periodAt, activePlan } = require('./budget-schedule');

const problem = (status, message) => Object.assign(new Error(message), { status });
const cents = value => Number.isSafeInteger(value) && value >= 0;
const validName = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 100;
const distinct = values => new Set(values).size === values.length;

function validatedPlan(input, today = todayInTimeZone(), checkStart = true) {
  if (!input || !validDate(input.start) || input.start.startsWith('0000') || !cents(input.budget) || !input.budget)
    throw problem(422, 'Enter a valid start date and positive spending limit.');
  const startError = budgetStartDateError(input.start, today);
  if (checkStart && startError) throw problem(422, startError);
  if (input.autoRepeat != null && typeof input.autoRepeat !== 'boolean') throw problem(422, 'Choose whether this budget repeats.');
  if (!Array.isArray(input.accountIds) || input.accountIds.length > 100 || !input.accountIds.every(uuid))
    throw problem(422, 'Select valid accounts for this budget.');
  const accountIds = input.accountIds.map(id => id.toLowerCase());
  if (!distinct(accountIds)) throw problem(422, 'An account can only be selected once.');
  if (!Array.isArray(input.categories) || !input.categories.length || input.categories.length > 100)
    throw problem(422, 'Select between 1 and 100 budget categories.');

  const categories = input.categories.map(category => {
    if (!category || !Number.isSafeInteger(category.id) || !validName(category.name) || !cents(category.allocation))
      throw problem(422, 'Each category needs a name and a valid allocation in cents.');
    const targets = category.targets ?? (category.subcategory ? [{ name: category.subcategory, cents: category.allocation }] : []);
    if (!Array.isArray(targets) || targets.length > 100 || targets.some(t => !t || !validName(t.name) || !cents(t.cents)))
      throw problem(422, 'Each expense needs a name and a valid amount in cents.');
    if (!distinct(targets.map(t => t.name.trim().toLowerCase())))
      throw problem(422, 'Each expense name must be unique within its category.');
    if (targets.length && targets.reduce((sum, t) => sum + BigInt(t.cents), 0n) !== BigInt(category.allocation))
      throw problem(422, 'Expense amounts must add up to their category allocation.');
    return { id: category.id, name: category.name.trim(), allocation: category.allocation,
      targets: targets.map(t => ({ name: t.name.trim(), cents: t.cents })) };
  });
  if (!distinct(categories.map(c => c.id)) || !distinct(categories.map(c => c.name.toLowerCase())))
    throw problem(422, 'Each budget category must be unique.');
  if (categories.reduce((sum, c) => sum + BigInt(c.allocation), 0n) !== BigInt(input.budget))
    throw problem(422, 'Left to assign must be exactly $0.00 before saving.');
  return { start: input.start, budget: input.budget, categories, accountIds,
    ...(input.autoRepeat != null ? { autoRepeat: input.autoRepeat } : {}) };
}

// Drafts may be incomplete, including an empty budget or money left to assign.
function validatedDraft(input, today = todayInTimeZone()) {
  const amount = value => typeof value === 'string' && /^(?:\d{1,14}(?:\.\d{0,2})?)?$/.test(value);
  if (!input || !['create','edit','replace','schedule'].includes(input.mode) || !validDate(input.start) ||
      !amount(input.budget) || !Array.isArray(input.accountIds) || input.accountIds.length > 100 ||
      !input.accountIds.every(uuid) || !distinct(input.accountIds) || !Array.isArray(input.categories) ||
      input.categories.length > 100 || !distinct(input.categories.map(c => c?.id)))
    throw problem(422, 'Review the draft date, accounts and amounts.');
  const startError = budgetStartDateError(input.start, today);
  if (startError && !input.target) throw problem(422, startError);
  const categories = input.categories.map(c => {
    const targets = c?.targets ?? [];
    if (!c || !Number.isSafeInteger(c.id) || !validName(c.name) || !amount(c.allocation) ||
        !Array.isArray(targets) || targets.length > 100 || targets.some(t => !t || !validName(t.name) || !cents(t.cents)))
      throw problem(422, 'Review the categories in this draft.');
    return { id: c.id, name: c.name, allocation: c.allocation, targets: targets.map(t => ({ name: t.name, cents: t.cents })) };
  });
  if (input.autoRepeat != null && typeof input.autoRepeat !== 'boolean') throw problem(422, 'Choose whether this budget repeats.');
  if (input.target != null && (!uuid(input.target.id) || !validDate(input.target.start))) throw problem(422, 'Reopen the selected budget.');
  return { mode: input.mode, ...(input.target ? { target: input.target } : {}), ...(input.autoRepeat != null ? { autoRepeat: input.autoRepeat } : {}), start: input.start, budget: input.budget, accountIds: input.accountIds, categories, imported: input.imported === true };
}

async function readState(client, userId, environment, today = todayInTimeZone()) {
  const { rows: [row] } = await client.query(`SELECT p.user_id,p.schedule_state,p.schedule_action,p.revision, to_char(p.starts_on, 'YYYY-MM-DD') AS start,
    p.limit_cents, p.categories, p.account_ids, d.id AS draft_id, d.base_revision, d.editor, d.saved_at
    FROM (VALUES ($1::uuid, $2::text)) AS owner(id, environment)
    LEFT JOIN LATERAL (SELECT * FROM monthly_budget_plans
      WHERE user_id=owner.id AND environment=owner.environment ORDER BY revision DESC LIMIT 1) p ON true
    LEFT JOIN monthly_budget_drafts d ON d.user_id=owner.id AND d.environment=owner.environment`, [userId, environment]);
  const schedule = row.revision ? scheduleFromRow(row) : [];
  const draft = row.draft_id ? { id: row.draft_id, baseRevision: row.base_revision,
    editor: validatedDraft(row.editor, row.editor.start), savedAt: row.saved_at } : null;
  return { schedule, action: row.schedule_action, snapshot: { environment, revision: row.revision ?? 0, ...resolveSchedule(schedule, today), ...(draft ? { draft } : {}) } };
}
async function readCurrent(client, userId, environment, today) { return (await readState(client, userId, environment, today)).snapshot; }

async function savePlan(pool, userId, sessionVersion, environment, revision, plan, draftId, sandboxPlans, operation, target, today) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Lock the owner even for the first save, when there is no plan row to lock.
    const { rows: [owner] } = await client.query(`SELECT access_role, trial_ends_at, premium_ends_at, email_verified_at, session_version${sandboxPlans ? ', sandbox_plan_role' : ''}
      FROM users WHERE id=$1 FOR UPDATE`, [userId]);
    if (!owner || owner.session_version !== sessionVersion) throw problem(401, 'Please log in again.');
    if (!owner.email_verified_at || owner.access_role === 'guest') throw problem(403, 'A verified account is required.');
    const { snapshot: current, schedule, action: lastAction } = await readState(client, userId, environment, today);
    const mode = operation || (revision === 0 ? 'create' : 'edit');
    const action = { mode, target: target ?? null, plan };
    if (current.revision !== revision) {
      if (current.revision === revision + 1 && isDeepStrictEqual(action, lastAction)) {
        await client.query('COMMIT'); return current;
      }
      throw problem(409, 'Your saved plan changed on another device. Reopen the latest plan before saving.');
    }
    if (draftId && current.draft?.id !== draftId)
      throw problem(409, 'The saved draft changed. Reopen it before publishing.');
    if (!['create','edit','replace','schedule','cancel'].includes(mode)) throw problem(422, 'Choose a valid budget action.');
    const nextSchedule = changeSchedule(schedule, plan, mode, target, today);
    const policy = permissions(owner.sandbox_plan_role || effectiveRole(owner));
    if (mode !== 'cancel' && policy.maxBudgetCategories !== null && plan.categories.length > policy.maxBudgetCategories)
      throw problem(403, `Your plan allows up to ${policy.maxBudgetCategories} budget categories.`);
    if (mode !== 'cancel' && plan.accountIds.length) {
      const { rowCount } = await client.query(`SELECT a.id FROM accounts a
        JOIN bank_connections b ON b.id=a.connection_id AND b.user_id=a.user_id
        WHERE a.user_id=$1 AND a.id=ANY($2::uuid[]) AND b.plaid_environment=$3 AND b.provider='plaid'
        AND a.archived_at IS NULL AND a.source='plaid' AND a.currency='CAD'
        AND (a.scope='personal' OR $4::boolean) AND b.status IN ('connected','reconnect_required')
        AND a.account_type IN ('cash','chequing','savings','credit_card') FOR SHARE OF a,b`,
      [userId, plan.accountIds, environment, policy.businessAccounts]);
      if (rowCount !== plan.accountIds.length) throw problem(422, 'An included account is unavailable. Review your account selection.');
    }
    const stored = mode === 'cancel' ? schedule.find(item => item.id === target.id) : plan;
    await client.query(`INSERT INTO monthly_budget_plans
      (user_id, environment, revision, starts_on, limit_cents, categories, account_ids, schedule_state, schedule_action)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [userId, environment, revision + 1, stored.start,
      stored.budget, JSON.stringify(stored.categories), stored.accountIds, JSON.stringify(nextSchedule), JSON.stringify(action)]);
    if (draftId && !(await client.query('DELETE FROM monthly_budget_drafts WHERE user_id=$1 AND environment=$2 AND id=$3', [userId, environment, draftId])).rowCount)
      throw problem(409, 'The saved draft changed. Reopen it before publishing.');
    const next = await readCurrent(client, userId, environment, today);
    await client.query('COMMIT');
    return next;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

function createBudgetPlans(pool, requireVerified, { origins = ['http://localhost:5173', 'http://127.0.0.1:5173'], environment = 'sandbox' } = {}) {
  const router = express.Router();
  function requestToday(req) {
    const today = todayInTimeZone(req.body.timeZone ?? 'UTC');
    if (!today) throw problem(400, 'Choose a valid time zone for your budget.');
    return today;
  }
  router.use(requireVerified, (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // Another tab can change the shared session cookie while this editor is open.
    if (req.get('X-FinClear-User') !== req.user.id) return res.status(409).json({ error: 'Your sign-in changed. Reload this page.' });
    if (!['sandbox', 'production'].includes(environment)) return res.status(503).json({ error: 'Budget environment unavailable.' });
    next();
  });
  router.use('/history', (req, res, next) => req.get('X-Plaid-Environment') === environment ? next()
    : res.status(409).json({ error: 'The bank environment changed. Reopen budget history.' }));
  router.get('/history', budgetHistoryHandler(pool, environment));
  router.get('/history/:end', budgetHistoryDetailHandler(pool, environment));
  router.get('/', async (req, res) => {
    try { const today = todayInTimeZone(req.query.timeZone ?? 'UTC'); if (!today) return res.status(400).json({ error: 'Invalid budget time zone.' }); res.json(await readCurrent(pool, req.user.id, environment, today)); }
    catch { res.status(503).json({ error: 'Unable to load your saved budget. Please try again.' }); }
  });
  router.use((req, res, next) => {
    if (['GET','HEAD'].includes(req.method)) return next();
    if (!origins.includes(req.get('Origin')) || !req.is('application/json'))
      return res.status(403).json({ error: 'Request origin or content type is not allowed.' });
    if (req.body?.environment !== environment) return res.status(409).json({ error: 'The bank environment changed. Reload this page.' });
    next();
  });
  router.route('/draft').put(async (req, res) => {
    const { revision, draftId, editor } = req.body;
    if (!Number.isSafeInteger(revision) || revision < 0 || (draftId !== null && !uuid(draftId)))
      return res.status(400).json({ error: 'Invalid draft version.' });
    try {
      const value = validatedDraft(editor, requestToday(req));
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [req.user.id]);
        const { snapshot: current, schedule } = await readState(client, req.user.id, environment, requestToday(req));
        if (value.target) {
          const base = schedule.find(item => item.id === value.target.id);
          const period = base && periodAt(base, value.target.start);
          const actual = activePlan(schedule, value.target.start);
          if (!period || actual?.id !== base.id || period.start !== value.target.start || period.end < requestToday(req)) throw problem(422, 'Reopen the selected budget period.');
          if (value.start !== period.start) { const error = budgetStartDateError(value.start, requestToday(req)); if (error) throw problem(422, error); }
          if (value.mode === 'replace' && value.start !== period.start) throw problem(422, 'Replacement must keep the selected period’s dates.');
        }
        if (current.revision !== revision) throw problem(409, 'Your saved plan changed. Review the latest plan before saving this draft.');
        if ((current.draft?.id ?? null) !== draftId) {
          if (current.draft?.baseRevision === revision && isDeepStrictEqual(current.draft.editor, value)) {
            await client.query('COMMIT');
            return res.json(current);
          }
          throw problem(409, 'The saved draft changed. Reopen it to see the latest version.');
        }
        await client.query(`INSERT INTO monthly_budget_drafts(user_id,environment,base_revision,editor)
          VALUES ($1,$2,$3,$4) ON CONFLICT (user_id,environment) DO UPDATE
          SET base_revision=excluded.base_revision, editor=excluded.editor, id=gen_random_uuid(), saved_at=now()`,
          [req.user.id, environment, revision, JSON.stringify(value)]);
        const next = await readCurrent(client, req.user.id, environment, requestToday(req));
        await client.query('COMMIT');
        res.json(next);
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally { client.release(); }
    } catch (error) { res.status(error.status || 503).json({ error: error.status ? error.message : 'Unable to save this draft.' }); }
  }).delete(async (req, res) => {
    if (!uuid(req.body.draftId)) return res.status(400).json({ error: 'Invalid draft version.' });
    try {
      const result = await pool.query('DELETE FROM monthly_budget_drafts WHERE user_id=(SELECT id FROM users WHERE id=$1 FOR UPDATE) AND environment=$2 AND id=$3',
        [req.user.id, environment, req.body.draftId]);
      if (!result.rowCount) return res.status(409).json({ error: 'The saved draft changed. Review the latest version.' });
      res.json(await readCurrent(pool, req.user.id, environment, requestToday(req)));
    } catch { res.status(503).json({ error: 'Unable to discard this draft.' }); }
  });
  router.put('/', async (req, res) => {
    const { revision, plan, draftId, operation, target } = req.body;
    if (draftId != null && !uuid(draftId)) return res.status(400).json({ error: 'Invalid draft version.' });
    if (!Number.isSafeInteger(revision) || revision < 0) return res.status(400).json({ error: 'A valid budget revision is required.' });
    try {
      const today = requestToday(req);
      if (operation === 'cancel' && !target) throw problem(422, 'Choose a scheduled budget to cancel.');
      const value = operation === 'cancel' ? null : validatedPlan(plan, today, !['edit','replace'].includes(operation));
      if (target != null && (!uuid(target.id) || !validDate(target.start))) throw problem(422, 'Reopen the selected budget.');
      res.json(await savePlan(pool, req.user.id, req.sessionVersion, environment, revision, value, draftId, req.user.sandboxPlanChanges, operation, target, today));
    }
    catch (error) { res.status(error.status || 503).json({ error: error.status ? error.message : 'Unable to save your budget. Please try again.' }); }
  });
  return router;
}

module.exports = { createBudgetPlans, validatedPlan };
