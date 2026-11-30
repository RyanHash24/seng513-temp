const { validDate } = require('./budget-spending');

function todayInTimeZone(timeZone = 'UTC', now = new Date()) {
  if (typeof timeZone !== 'string' || !timeZone || timeZone.length > 80) return null;
  try {
    return new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch { return null; }
}

function budgetStartDateError(start, today = todayInTimeZone()) {
  if (!validDate(start) || start.startsWith('0000')) return 'Choose a valid budget start date.';
  const anchor = new Date(start + 'T00:00:00Z');
  const next = new Date(anchor);
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const last = new Date(next);
  last.setUTCMonth(last.getUTCMonth() + 1);
  last.setUTCDate(0);
  next.setUTCDate(Math.min(anchor.getUTCDate(), last.getUTCDate()));
  if (next.getTime() <= new Date(today + 'T00:00:00Z').getTime())
    return 'This budget period has already ended. Choose a start date whose monthly period includes today, or schedule a future budget.';
  return '';
}

module.exports = { todayInTimeZone, budgetStartDateError };
