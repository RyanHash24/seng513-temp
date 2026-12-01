import test from 'node:test';
import assert from 'node:assert/strict';
import { monthlyMoney, validateMonthlyReport, type MonthlyReport } from '../src/monthlyReportData.ts';

const report: MonthlyReport = { userId: 'owner', environment: 'sandbox', scope: 'personal', month: '2026-11',
  periodStart: '2026-11-01', periodEnd: '2026-11-30', through: '2026-11-29', generatedAt: '2026-11-29T12:00:00Z',
  transactionCount: 3, accounts: [{ id: 'card', name: 'Credit card', mask: '3333', currency: 'CAD', accountType: 'credit_card',
    institution: 'RBC', archived: false, transactionCount: 3 }],
  currencies: [{ currency: 'CAD', incomeCents: '100000', purchasesCents: '50000', refundsCents: '2500', netSpendingCents: '47500',
    netCashFlowCents: '52500', categories: [{ name: 'Shopping', netSpendingCents: '47500' }] }], budget: null };

test('monthly reports preserve exact cents, refund credits and distinct user/environment/month identity', () => {
  assert.equal(validateMonthlyReport(report, '2026-11', 'owner', 'sandbox'), report);
  assert.equal(monthlyMoney('999999999999999999', 'CAD'), 'CAD 9,999,999,999,999,999.99');
  assert.equal(monthlyMoney('-1025', 'USD'), 'USD −10.25');
  for (const invalid of [{ ...report, userId: 'another' }, { ...report, environment: 'production' },
    { ...report, scope: 'business' }, { ...report, month: '2026-10' }, { ...report, through: '2026-12-01' },
    { ...report, periodEnd: '2026-11-31' }, { ...report, budget: {} }, { ...report, accounts: undefined }]) {
    assert.throws(() => validateMonthlyReport(invalid, '2026-11', 'owner', 'sandbox'));
  }
});

test('incorrect category sums or cash-flow math are rejected, while empty months remain valid', () => {
  const total = report.currencies[0];
  for (const invalid of [{ ...total, netCashFlowCents: '100000' }, { ...total, netSpendingCents: '50000' },
    { ...total, categories: [{ name: 'Shopping', netSpendingCents: '45000' }] }, { ...total, refundsCents: 25.1 }]) {
    assert.throws(() => validateMonthlyReport({ ...report, currencies: [invalid] }, '2026-11', 'owner', 'sandbox'));
  }
  const empty = { ...report, accounts: [], currencies: [], transactionCount: 0 };
  assert.equal(validateMonthlyReport(empty, '2026-11', 'owner', 'sandbox'), empty);
  const refund = { ...total, purchasesCents: '0', refundsCents: '1000', netSpendingCents: '-1000', incomeCents: '0',
    netCashFlowCents: '1000', categories: [{ name: 'Shopping', netSpendingCents: '-1000' }] };
  assert.doesNotThrow(() => validateMonthlyReport({ ...report, currencies: [refund] }, '2026-11', 'owner', 'sandbox'));
});
