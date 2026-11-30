import assert from 'node:assert/strict';
import test from 'node:test';
import { allocationError, moveExpenseIncrease, parsePlanAmount, planStartError, previewPlanAmount, scaleTargets, setExpenseAmount, type PlanEditorState } from '../src/budgetEditorState.ts';

test('a plan can only save when allocations match the spending limit to the cent', () => {
  assert.match(allocationError(360000, [355000]), /remaining \$50\.00/);
  assert.match(allocationError(360000, [359999]), /remaining \$0\.01/);
  assert.match(allocationError(360000, [360001]), /Reduce allocations by \$0\.01/);
  assert.equal(allocationError(360000, [165000, 195000]), '');
  assert.equal(allocationError(30, [10, 20]), '');
  for (const [budget, allocations] of [[0, []], [NaN, [100]], [100, [-1, 101]], [100, [NaN]]]) {
    assert.notEqual(allocationError(budget as number, allocations as number[]), '');
  }
});

test('editing one expense updates the category total without changing the other expenses', () => {
  const category = { id: 1, name: 'Home & bills', allocation: '1650', targets: [
    { name: 'Rent', cents: 150000 }, { name: 'Phone', cents: 8000 }, { name: 'Wi-Fi', cents: 7000 },
  ] };
  const updated = setExpenseAmount(category, 'Phone', 9500);
  assert.equal(updated.allocation, '1665');
  assert.deepEqual(updated.targets, [
    { name: 'Rent', cents: 150000 }, { name: 'Phone', cents: 9500 }, { name: 'Wi-Fi', cents: 7000 },
  ]);
  assert.equal(category.allocation, '1650');
});

test('resizing a category preserves its proportions and accounts for every cent', () => {
  const updated = scaleTargets([{ name: 'A', cents: 100 }, { name: 'B', cents: 100 }, { name: 'C', cents: 100 }], 100);
  assert.deepEqual(updated.map(target => target.cents), [34, 33, 33]);
  assert.equal(updated.reduce((total, target) => total + target.cents, 0), 100);
});

test('editing accepts the selected recurring period and scheduling requires a future date', () => {
  const editor = { mode: 'edit' as const, start: '2027-02-28', target: { id: 'period', start: '2027-02-28', end: '2027-03-30' }, budget: '100', categories: [], accountIds: [] };
  assert.equal(planStartError(editor, '2027-03-29'), '');
  assert.equal(planStartError({ ...editor, start: '2027-03-01' }, '2027-03-29'), '');
  assert.match(planStartError({ ...editor, mode: 'schedule', start: '2027-03-29' }, '2027-03-29'), /future/);
});

const transferPlan: PlanEditorState = { mode: 'edit', start: '2026-11-29', budget: '2000', accountIds: ['checking'],
  categories: [{ id: 1, name: 'Home & bills', allocation: '1650', targets: [
    { name: 'Rent', cents: 150000 }, { name: 'Phone', cents: 8000 }, { name: 'Wi-Fi', cents: 7000 },
  ] }, { id: 2, name: 'Shopping', allocation: '350', targets: [{ name: 'Clothing', cents: 30000 }, { name: 'Phone', cents: 5000 }] }] };
const total = (plan: PlanEditorState) => plan.categories.reduce((sum, category) => sum + parsePlanAmount(category.allocation)!, 0);

test('inline amount parsing preserves cents and rejects negative, blank, fractional-cent and unsafe inputs', () => {
  assert.equal(parsePlanAmount('0.01'), 1);
  assert.equal(parsePlanAmount('1650.50'), 165050);
  assert.equal(parsePlanAmount('25.'), 2500);
  assert.equal(parsePlanAmount('90071992547409.91'), Number.MAX_SAFE_INTEGER);
  for (const value of ['', ' ', '-1', '1.001', 'NaN', 'Infinity', '1e3', '90071992547409.92']) assert.equal(parsePlanAmount(value), null);
});

test('expense impact previews leave the saved draft untouched and show the exact imbalance', () => {
  const before = structuredClone(transferPlan);
  const next = previewPlanAmount(transferPlan, { categoryId: 1, expense: 'Rent' }, '1550.01');
  assert.equal(next.categories[0].allocation, '1700.01');
  assert.equal(total(next), 205001);
  assert.match(allocationError(200000, next.categories.map(category => parsePlanAmount(category.allocation)!)), /\$50\.01/);
  assert.deepEqual(transferPlan, before);
  assert.equal(next.budget, transferPlan.budget);
  assert.throws(() => previewPlanAmount(transferPlan, {}, '0'), /greater than/);
  assert.throws(() => previewPlanAmount(transferPlan, { categoryId: 999 }, '10'), /category changed/);
  assert.throws(() => previewPlanAmount(transferPlan, { categoryId: 1, expense: 'Missing' }, '10'), /expense changed/);
});

test('moving an increase across categories keeps the spending limit and every cent balanced', () => {
  const next = moveExpenseIncrease(transferPlan, { categoryId: 1, expense: 'Rent' }, '1550.01', { categoryId: 2, name: 'Clothing' });
  assert.equal(next.categories[0].allocation, '1700.01');
  assert.equal(next.categories[1].allocation, '299.99');
  assert.equal(next.categories[1].targets![0].cents, 24999);
  assert.equal(next.categories[1].targets![1].cents, 5000);
  assert.equal(next.budget, '2000');
  assert.equal(total(next), 200000);
  assert.equal(allocationError(200000, next.categories.map(category => parsePlanAmount(category.allocation)!)), '');
  assert.equal(transferPlan.categories[1].targets![0].cents, 30000);
  const alreadyUnbalanced = moveExpenseIncrease({ ...transferPlan, budget: '1999.99' }, { categoryId: 1, expense: 'Rent' }, '1550', { categoryId: 2, name: 'Clothing' });
  assert.match(allocationError(199999, alreadyUnbalanced.categories.map(category => parsePlanAmount(category.allocation)!)), /\$0\.01/);
});

test('same-category moves, exact depletion and duplicate expense names use the selected source', () => {
  const same = moveExpenseIncrease(transferPlan, { categoryId: 1, expense: 'Rent' }, '1580', { categoryId: 1, name: 'Phone' });
  assert.equal(same.categories[0].allocation, '1650');
  assert.equal(same.categories[0].targets![1].cents, 0);
  assert.equal(total(same), 200000);
  const duplicate = moveExpenseIncrease(transferPlan, { categoryId: 1, expense: 'Phone' }, '100', { categoryId: 2, name: 'Phone' });
  assert.equal(duplicate.categories[0].targets![1].cents, 10000);
  assert.equal(duplicate.categories[1].targets![1].cents, 3000);
  assert.equal(total(duplicate), 200000);
});

test('invalid money moves cannot overdraw a donor, use the destination itself, or mutate the draft', () => {
  const original = structuredClone(transferPlan);
  for (const [value, source] of [['1900', { categoryId: 2, name: 'Clothing' }], ['1550', { categoryId: 1, name: 'Rent' }],
    ['1500', { categoryId: 2, name: 'Clothing' }], ['1499', { categoryId: 2, name: 'Clothing' }],
    ['1550', { categoryId: 9, name: 'Missing' }], ['1550.001', { categoryId: 2, name: 'Clothing' }]] as const) {
    assert.throws(() => moveExpenseIncrease(transferPlan, { categoryId: 1, expense: 'Rent' }, value, source));
  }
  assert.deepEqual(transferPlan, original);
  const resized = previewPlanAmount(transferPlan, { categoryId: 2 }, '350.01');
  assert.equal(resized.categories[1].targets!.reduce((sum, target) => sum + target.cents, 0), 35001);
});
