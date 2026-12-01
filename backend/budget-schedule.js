const { randomUUID } = require('node:crypto');
const { validDate } = require('./budget-spending');
const { budgetStartDateError } = require('./budget-start-date');
const DAY = 86400000;
const iso = date => date.toISOString().slice(0, 10);
const shift = (day, n) => iso(new Date(Date.parse(day + 'T00:00:00Z') + n * DAY));
const problem = message => Object.assign(new Error(message), { status: 422 });

function periodAt(plan, day) {
  if (day < plan.start) return null;
  const start = new Date(plan.start + 'T00:00:00Z');
  const anniversary = offset => {
    const next = new Date(start); next.setUTCDate(1); next.setUTCMonth(next.getUTCMonth() + offset);
    const last = new Date(next); last.setUTCMonth(last.getUTCMonth() + 1); last.setUTCDate(0);
    next.setUTCDate(Math.min(plan.anchorDay || start.getUTCDate(), last.getUTCDate()));
    return iso(next);
  };
  let offset = (Number(day.slice(0, 4)) - start.getUTCFullYear()) * 12 + Number(day.slice(5, 7)) - 1 - start.getUTCMonth();
  if (anniversary(offset) > day) offset--;
  if (offset < 0 || (!plan.autoRepeat && offset > 0)) return null;
  return { start: offset === 0 ? plan.start : anniversary(offset), end: shift(anniversary(offset + 1), -1) };
}
function firstPeriod(plan) { return periodAt({ ...plan, autoRepeat: true }, plan.start); }
function fromRow(row) {
  return { start: row.start, budget: Number(row.budget ?? row.limit_cents), categories: row.categories,
    accountIds: row.accountIds ?? row.account_ids };
}
function scheduleFromRow(row) {
  if (Array.isArray(row.schedule_state)) return row.schedule_state.map(plan => ({ ...fromRow(plan),
    id: plan.id, autoRepeat: plan.autoRepeat, anchorDay: plan.anchorDay }));
  if (!row.start) return [];
  // A stable legacy identity avoids treating previous revisions as independent scheduled plans.
  return [{ ...fromRow(row), id: row.user_id, autoRepeat: true, anchorDay: Number(row.start.slice(8)) }];
}
function sorted(plans) { return [...plans].sort((a, b) => a.start.localeCompare(b.start)); }
function publicPlan(plan, period = firstPeriod(plan)) {
  const { anchorDay, ...value } = plan;
  return { ...value, ...period };
}
function activePlan(plans, day) {
  const ordered = sorted(plans);
  const candidate = ordered.filter(plan => plan.start <= day).at(-1);
  if (!candidate) return null;
  const period = periodAt(candidate, day);
  return period ? publicPlan(candidate, period) : null;
}
function validateSchedule(plans) {
  const ordered = sorted(plans);
  for (let i = 1; i < ordered.length; i++) {
    const prior = ordered[i - 1], next = ordered[i];
    const first = firstPeriod(prior);
    if (next.start <= first.end) throw problem(`This budget overlaps ${first.start} to ${first.end}. Choose a start date after that period.`);
    if (prior.autoRepeat) {
      const cycle = periodAt(prior, next.start);
      if (!cycle || cycle.start !== next.start)
        throw problem(`This date overlaps an automatically repeated budget. Choose ${shift(cycle.end, 1)} or turn off auto-repeat on the earlier plan first.`);
    }
  }
  return ordered;
}
function resolveSchedule(plans, today) {
  const active = activePlan(plans, today);
  const scheduledPlans = sorted(plans).filter(plan => plan.start > today).map(plan => publicPlan(plan));
  return { plan: active || scheduledPlans[0] || null, scheduledPlans,
    hasHistory: plans.length > 0, previousPlan: plans.length ? publicPlan(sorted(plans).at(-1)) : null };
}
function changeSchedule(plans, value, operation, target, today) {
  const ordered = sorted(plans);
  if (operation === 'create' || operation === 'schedule') {
    if (operation === 'schedule' && value.start <= today) throw problem('Choose a future start date to schedule a budget.');
    return validateSchedule([...ordered, { ...value, id: randomUUID(), autoRepeat: value.autoRepeat !== false, anchorDay: Number(value.start.slice(8)) }]);
  }
  const current = activePlan(ordered, today) || resolveSchedule(ordered, today).scheduledPlans[0];
  const selected = target || (current && { id: current.id, start: current.start });
  const index = ordered.findIndex(plan => plan.id === selected?.id);
  if (index < 0 || !validDate(selected?.start)) throw problem('The selected budget no longer exists. Reopen Budget.');
  const original = ordered[index];
  const period = periodAt(original, selected.start);
  const cutoff = ordered[index + 1]?.start;
  if (!period || period.start !== selected.start || (cutoff && selected.start >= cutoff)) throw problem('Reopen the selected budget period before making changes.');
  if (operation === 'cancel') {
    if (original.start <= today || original.start !== selected.start) throw problem('Only a future scheduled plan can be cancelled.');
    return validateSchedule(ordered.filter(plan => plan.id !== original.id));
  }
  if (period.end < today) throw problem('Completed budget periods are read-only.');
  if (operation === 'replace' && value.start !== period.start) throw problem('Replacement must keep the selected period’s dates. Use Schedule a future budget for another period.');
  if (selected.start <= today && value.start > today) throw problem('Keep the current period active. Use Schedule a future budget to start later.');
  // An existing period may have been recurring for years; unchanged dates remain editable.
  if (value.start !== period.start) {
    const error = budgetStartDateError(value.start, today); if (error) throw problem(error);
  }
  const next = { ...value, id: original.id, autoRepeat: value.autoRepeat !== false,
    anchorDay: value.start === period.start ? original.anchorDay : Number(value.start.slice(8)) };
  if (period.start === original.start) ordered[index] = next;
  else {
    // Split at this occurrence so edits never rewrite completed periods.
    next.id = randomUUID(); ordered.push(next);
  }
  return validateSchedule(ordered);
}
module.exports = { periodAt, firstPeriod, fromRow, scheduleFromRow, publicPlan, activePlan, validateSchedule, resolveSchedule, changeSchedule };
