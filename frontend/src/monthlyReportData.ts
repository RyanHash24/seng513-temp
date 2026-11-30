import type { PlaidEnvironment } from './plaid';

export type MonthlyReport = {
  userId: string; environment: PlaidEnvironment; scope: 'personal'; month: string;
  periodStart: string; periodEnd: string; through: string; generatedAt: string; transactionCount: number;
  accounts: { id: string; name: string; mask: string | null; currency: string; accountType: string;
    institution: string; archived: boolean; transactionCount: number }[];
  currencies: { currency: string; incomeCents: string; purchasesCents: string; refundsCents: string;
    netSpendingCents: string; netCashFlowCents: string; categories: { name: string; netSpendingCents: string }[] }[];
  budget: { start: string; end: string; asOf: string; limitCents: string; spentCents: string; accountCount: number } | null;
};

/** Keep decimal cents exact, including amounts beyond JavaScript's safe integer range. */
export function monthlyMoney(cents: string, currency: string) {
  const value = BigInt(cents);
  const absolute = value < 0n ? -value : value;
  return `${currency} ${value < 0n ? '−' : ''}${(absolute / 100n).toLocaleString('en-CA')}.${String(absolute % 100n).padStart(2, '0')}`;
}

export function reportDate(day: string) {
  return new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(day + 'T00:00:00Z'));
}

export function validateMonthlyReport(value: unknown, month: string, userId: string, environment: PlaidEnvironment): MonthlyReport {
  const report = value as MonthlyReport | undefined;
  const cents = (value: unknown): value is string => typeof value === 'string' && /^-?\d{1,30}$/.test(value);
  const day = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  const count = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0;
  const currency = (value: unknown) => typeof value === 'string' && /^[A-Z]{3}$/.test(value);
  if (!report || report.userId !== userId || report.month !== month || report.environment !== environment || report.scope !== 'personal' ||
    !day(report.periodStart) || !day(report.periodEnd) || !day(report.through) || report.periodStart !== month + '-01' ||
    report.periodEnd.slice(0, 7) !== month || report.through < report.periodStart || report.through > report.periodEnd ||
    !Number.isFinite(Date.parse(report.generatedAt)) || !count(report.transactionCount) ||
    !Array.isArray(report.accounts) || report.accounts.some(account => !account || typeof account.id !== 'string' ||
      typeof account.name !== 'string' || typeof account.institution !== 'string' || typeof account.accountType !== 'string' ||
      (account.mask !== null && !/^\d{4}$/.test(account.mask)) || !currency(account.currency) ||
      typeof account.archived !== 'boolean' || !count(account.transactionCount)) ||
    !Array.isArray(report.currencies) || report.currencies.some(total => !total || !currency(total.currency) ||
      ![total.incomeCents, total.purchasesCents, total.refundsCents, total.netSpendingCents, total.netCashFlowCents].every(cents) ||
      BigInt(total.purchasesCents) - BigInt(total.refundsCents) !== BigInt(total.netSpendingCents) ||
      BigInt(total.incomeCents) - BigInt(total.netSpendingCents) !== BigInt(total.netCashFlowCents) ||
      !Array.isArray(total.categories) || total.categories.some(category => !category || typeof category.name !== 'string' || !cents(category.netSpendingCents)) ||
      total.categories.reduce((sum, category) => sum + BigInt(category.netSpendingCents), 0n) !== BigInt(total.netSpendingCents)) ||
    (report.budget !== null && (!report.budget || !day(report.budget.start) || !day(report.budget.end) || !day(report.budget.asOf) ||
      !cents(report.budget.limitCents) || !cents(report.budget.spentCents) || !count(report.budget.accountCount)))) {
    throw new Error('The monthly report could not be read. Please refresh and try again.');
  }
  return report;
}
