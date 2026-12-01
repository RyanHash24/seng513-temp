const test = require('node:test');
const assert = require('node:assert/strict');
const { todayInTimeZone, budgetStartDateError } = require('./budget-start-date');
const cases = [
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

test('budget starts follow the first calendar cycle, including month ends and leap years', () => {
  for (const [start, today, allowed] of cases)
    assert.equal(budgetStartDateError(start, today) === '', allowed, `${start} on ${today}`);
  for (const start of [null, '', '0000-01-01', '2026-02-30', '2026-13-01', '2026-11-31'])
    assert.match(budgetStartDateError(start, '2026-11-29'), /valid budget start date/);
});

test('the server derives today from its clock in the requested time zone', () => {
  const now = new Date('2026-11-30T02:00:00Z');
  assert.equal(todayInTimeZone('UTC', now), '2026-11-30');
  assert.equal(todayInTimeZone('America/Edmonton', now), '2026-11-29');
  assert.equal(budgetStartDateError('2026-10-31', todayInTimeZone('America/Edmonton', now)), '');
  assert.match(budgetStartDateError('2026-10-31', todayInTimeZone('UTC', now)), /already ended/);
  for (const zone of ['', 'Invalid/Zone', [], 'a'.repeat(81)]) assert.equal(todayInTimeZone(zone, now), null);
});
