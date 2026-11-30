import assert from 'node:assert/strict';
import test from 'node:test';
import { budgetStartDateError, getBudgetCycle, getPlanCycle } from '../src/budgetCycle.ts';

test('a future plan uses the actual reference day for its countdown and full monthly period', () => {
  const cycle = getBudgetCycle('2026-11-28', '2026-11-26');
  assert.equal(cycle.scheduled, true);
  assert.equal(cycle.daysUntilStart, 2);
  assert.equal(cycle.label, 'Nov 28 – Dec 27, 2026');
});

test('the plan becomes active on its start day', () => {
  const cycle = getBudgetCycle('2026-11-28', '2026-11-28');
  assert.equal(cycle.scheduled, false);
  assert.equal(cycle.daysUntilStart, 0);
  assert.equal(cycle.firstDay.toISOString().slice(0, 10), '2026-11-28');
});

test('monthly periods handle short months and year boundaries', () => {
  const monthEnd = getBudgetCycle('2027-01-31', '2027-02-20');
  assert.equal(monthEnd.label, 'Jan 31 – Feb 27, 2027');
  assert.equal(getBudgetCycle('2026-12-28', '2026-11-26').label, 'Dec 28, 2026 – Jan 27, 2027');
});

const startCases: [string, string, boolean][] = [
  [
    "2026-09-17",
    "2026-11-29",
    false
  ],
  [
    "2026-10-29",
    "2026-11-29",
    false
  ],
  [
    "2026-10-30",
    "2026-11-29",
    true
  ],
  [
    "2026-10-31",
    "2026-11-29",
    true
  ],
  [
    "2026-10-31",
    "2026-11-30",
    false
  ],
  [
    "2026-11-19",
    "2026-11-29",
    true
  ],
  [
    "2026-11-20",
    "2026-11-29",
    true
  ],
  [
    "2026-11-29",
    "2026-11-29",
    true
  ],
  [
    "2026-12-17",
    "2026-11-29",
    true
  ],
  [
    "2027-01-31",
    "2027-02-27",
    true
  ],
  [
    "2027-01-31",
    "2027-02-28",
    false
  ],
  [
    "2028-01-31",
    "2028-02-28",
    true
  ],
  [
    "2028-01-31",
    "2028-02-29",
    false
  ],
  [
    "2026-12-31",
    "2027-01-30",
    true
  ],
  [
    "2026-12-31",
    "2027-01-31",
    false
  ]
];

test('start dates allow only a first cycle containing today or a future first cycle', () => {
  for (const [start, today, allowed] of startCases) {
    assert.equal(budgetStartDateError(start, today) === '', allowed, `${start} on ${today}`);
  }
  for (const start of ['', '0000-01-01', '2026-02-30', '2026-13-01', '2026-11-31'])
    assert.match(budgetStartDateError(start, '2026-11-29'), /valid budget start date/);
});

test('server-selected recurring occurrences retain their original month-end boundary', () => {
  const cycle = getPlanCycle({ start: '2027-02-28', end: '2027-03-30', budget: 10000, categories: [] }, '2027-03-29');
  assert.equal(cycle.firstDay.toISOString().slice(0, 10), '2027-02-28');
  assert.equal(cycle.nextStart.toISOString().slice(0, 10), '2027-03-31');
  assert.equal(cycle.label, 'Feb 28 – Mar 30, 2027');
});

test('cycle day numbers include the first and last day and reset when repeating', () => {
  for (const [today, dayNumber] of [['2026-11-20', 1], ['2026-11-29', 10], ['2026-12-19', 30], ['2026-12-20', 1]] as const) {
    const cycle = getBudgetCycle('2026-11-20', today);
    assert.equal(cycle.dayNumber, dayNumber);
    assert.equal(cycle.cycleDays, 30 + (today === '2026-12-20' ? 1 : 0));
  }
  assert.equal(getBudgetCycle('2026-11-20', '2026-11-19').dayNumber, null);
});

test('cycle day counts handle daylight saving, leap days and explicit period boundaries', () => {
  const spring = getBudgetCycle('2026-03-01', '2026-03-09');
  assert.equal(spring.dayNumber, 9);
  assert.equal(spring.cycleDays, 31);
  const leap = getBudgetCycle('2028-02-01', '2028-02-29');
  assert.equal(leap.dayNumber, 29);
  assert.equal(leap.cycleDays, 29);
  const plan = { start: '2027-02-28', end: '2027-03-30', budget: 10000, categories: [] };
  assert.equal(getPlanCycle(plan, '2027-03-30').dayNumber, 31);
  assert.equal(getPlanCycle(plan, '2027-03-30').cycleDays, 31);
  assert.equal(getPlanCycle(plan, '2027-02-27').dayNumber, null);
  assert.equal(getPlanCycle(plan, '2027-03-31').dayNumber, null);
});
