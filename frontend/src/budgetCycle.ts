import { currentDay, type BudgetPlan } from './budgetState.ts';

const DAY_MS = 86_400_000;
const fullDate = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function cycleProgress(firstDay: Date, nextStart: Date, today: Date) {
  const cycleDays = Math.round((nextStart.getTime() - firstDay.getTime()) / DAY_MS);
  const dayNumber = today >= firstDay && today < nextStart
    ? Math.floor((today.getTime() - firstDay.getTime()) / DAY_MS) + 1
    : null;
  return { cycleDays, dayNumber };
}

export function budgetStartDateError(start: string, todayValue = currentDay()): string {
  const date = new Date(`${start}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || start.startsWith('0000') ||
      !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== start)
    return 'Choose a valid budget start date.';
  const firstCycle = getBudgetCycle(start, start);
  if (firstCycle.nextStart.getTime() <= new Date(`${todayValue}T00:00:00Z`).getTime())
    return 'This budget period has already ended. Choose a start date whose monthly period includes today, or schedule a future budget.';
  return '';
}

export function getBudgetCycle(start: string, todayValue = currentDay()) {
  const anchor = new Date(`${start}T00:00:00Z`);
  const today = new Date(`${todayValue}T00:00:00Z`);
  const scheduled = today < anchor;

  function anniversary(offset: number) {
    const year = anchor.getUTCFullYear();
    const month = anchor.getUTCMonth() + offset;
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(anchor.getUTCDate(), lastDay)));
  }

  let offset = 0;
  if (!scheduled) {
    offset = (today.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + today.getUTCMonth() - anchor.getUTCMonth();
    if (today < anniversary(offset)) offset -= 1;
  }
  const firstDay = anniversary(offset);
  const nextStart = anniversary(offset + 1);
  const lastDay = new Date(nextStart.getTime() - DAY_MS);
  const firstLabel = firstDay.getUTCFullYear() === lastDay.getUTCFullYear() ? shortDate.format(firstDay) : fullDate.format(firstDay);

  return {
    firstDay, nextStart, scheduled,
    ...cycleProgress(firstDay, nextStart, today),
    daysLeft: Math.ceil((nextStart.getTime() - today.getTime()) / DAY_MS),
    daysUntilStart: Math.max(0, Math.ceil((anchor.getTime() - today.getTime()) / DAY_MS)),
    label: `${firstLabel} – ${fullDate.format(lastDay)}`,
  };
}

export function getPlanCycle(plan: BudgetPlan, todayValue = currentDay()) {
  if (!plan.end) return getBudgetCycle(plan.start, todayValue);
  const firstDay = new Date(plan.start + 'T00:00:00Z');
  const lastDay = new Date(plan.end + 'T00:00:00Z');
  const nextStart = new Date(lastDay.getTime() + DAY_MS);
  const today = new Date(todayValue + 'T00:00:00Z');
  const firstLabel = firstDay.getUTCFullYear() === lastDay.getUTCFullYear() ? shortDate.format(firstDay) : fullDate.format(firstDay);
  return { firstDay, nextStart, scheduled: today < firstDay,
    ...cycleProgress(firstDay, nextStart, today),
    daysLeft: Math.max(0, Math.ceil((nextStart.getTime() - today.getTime()) / DAY_MS)),
    daysUntilStart: Math.max(0, Math.ceil((firstDay.getTime() - today.getTime()) / DAY_MS)),
    label: `${firstLabel} – ${fullDate.format(lastDay)}` };
}
