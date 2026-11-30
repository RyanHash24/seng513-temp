const test = require('node:test');
const assert = require('node:assert/strict');
const { activePlan, resolveSchedule, validateSchedule, changeSchedule, periodAt, scheduleFromRow } = require('./budget-schedule');
const base = { id: '11111111-1111-4111-8111-111111111111', start: '2026-11-20', anchorDay: 20, autoRepeat: true,
  budget: 360000, categories: [], accountIds: [] };
const january = { ...base, start: '2027-01-20', budget: 400000 };
const target = { id: base.id, start: base.start };

test('loading an older schedule retains budget boundaries and strips retired fields', () => {
  const plans = scheduleFromRow({ schedule_state: [{ ...base, expectedIncome: 420000, retiredFeature: true }] });
  assert.deepEqual(plans, [base]);
  assert.equal(activePlan(plans, '2026-11-29').budget, base.budget);
});

test('scheduling preserves the active period, renews intervening periods and activates on the chosen day', () => {
  const plans = changeSchedule([base], january, 'schedule', null, '2026-11-29');
  const now = resolveSchedule(plans, '2026-11-29');
  assert.equal(now.plan.budget, 360000);
  assert.equal(now.plan.start, '2026-11-20');
  assert.equal(now.plan.end, '2026-12-19');
  assert.equal(now.scheduledPlans[0].start, '2027-01-20');
  assert.equal(activePlan(plans, '2026-12-25').start, '2026-12-20');
  assert.equal(activePlan(plans, '2027-01-19').budget, 360000);
  assert.equal(activePlan(plans, '2027-01-20').budget, 400000);
  assert.equal(activePlan(plans, '2027-02-20').start, '2027-02-20');
});

test('explicit and automatically repeated overlaps are rejected, including identical windows', () => {
  for (const start of ['2026-11-29', '2026-12-19', '2027-01-01', '2027-01-14'])
    assert.throws(() => changeSchedule([base], { ...january, start }, 'schedule', null, '2026-11-29'));
  assert.throws(() => validateSchedule([base, { ...base, id: 'other' }]), /overlaps/);
  assert.throws(() => changeSchedule([base], january, 'edit', target, '2026-11-29'), /Schedule a future/);
});

test('auto-repeat can stop after this period while retaining a separately scheduled future plan', () => {
  const plans = changeSchedule([base], january, 'schedule', null, '2026-11-29');
  const stopped = changeSchedule(plans, { ...base, autoRepeat: false }, 'edit', target, '2026-11-29');
  assert.equal(activePlan(stopped, '2026-12-19').budget, 360000);
  assert.equal(activePlan(stopped, '2026-12-20'), null);
  assert.equal(resolveSchedule(stopped, '2026-12-20').scheduledPlans[0].budget, 400000);
  assert.equal(activePlan(stopped, '2027-01-20').budget, 400000);
  assert.doesNotThrow(() => changeSchedule([{ ...base, autoRepeat: false }], { ...january, start: '2027-01-01' }, 'schedule', null, '2026-11-29'));
});

test('replacement keeps selected dates and leaves other explicitly scheduled plans untouched', () => {
  const plans = changeSchedule([base], january, 'schedule', null, '2026-11-29');
  const future = plans[1];
  const changed = changeSchedule(plans, { ...base, budget: 370000 }, 'replace', target, '2026-11-29');
  assert.equal(changed[0].budget, 370000);
  assert.deepEqual(changed[1], future);
  assert.throws(() => changeSchedule(plans, january, 'replace', target, '2026-11-29'), /keep the selected period/);
  assert.throws(() => changeSchedule(plans, base, 'replace', { id: 'foreign', start: base.start }, '2026-11-29'), /no longer exists/);
});

test('editing a recurring occurrence preserves older periods and month-end anchors', () => {
  const monthEnd = { ...base, start: '2027-01-31', anchorDay: 31 };
  assert.deepEqual(periodAt(monthEnd, '2027-02-28'), { start: '2027-02-28', end: '2027-03-30' });
  const edited = changeSchedule([monthEnd], { ...monthEnd, start: '2027-02-28', budget: 370000 }, 'replace', { id: base.id, start: '2027-02-28' }, '2027-03-29');
  assert.equal(activePlan(edited, '2027-02-01').budget, 360000);
  assert.equal(activePlan(edited, '2027-03-29').budget, 370000);
  assert.equal(activePlan(edited, '2027-03-31').start, '2027-03-31');
});

test('cancelling a future plan preserves current data and cannot remove an active period', () => {
  const plans = changeSchedule([base], january, 'schedule', null, '2026-11-29');
  assert.deepEqual(changeSchedule(plans, null, 'cancel', { id: plans[1].id, start: january.start }, '2026-11-29'), [base]);
  assert.throws(() => changeSchedule(plans, null, 'cancel', target, '2026-11-29'), /Only a future/);
});
