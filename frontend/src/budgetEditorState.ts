import { currentDay, type BudgetCategory, type Target } from './budgetState.ts';
import { budgetStartDateError } from './budgetCycle.ts';

export type DraftCategory = Omit<BudgetCategory, 'allocation'> & { allocation: string };
export type PlanEditorState = {
  mode: 'create' | 'edit' | 'schedule';
  autoRepeat?: boolean;
  target?: { id: string; start: string; end?: string };
  start: string;
  budget: string;
  categories: DraftCategory[];
  accountIds: string[];
};

export type PlanAmountTarget = { categoryId?: number; expense?: string };
export type ExpenseAddress = { categoryId: number; name: string };

export function parsePlanAmount(value: string): number | null {
  if (!/^\d+(\.\d{0,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ''] = value.trim().split('.');
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : null;
}

function draftDollars(value: number) {
  const amount = BigInt(value);
  const fraction = amount % 100n;
  return fraction === 0n ? String(amount / 100n) : `${amount / 100n}.${String(fraction).padStart(2, '0').replace(/0$/, '')}`;
}

/** Build a preview without modifying the editor or its expense arrays. */
export function previewPlanAmount(editor: PlanEditorState, target: PlanAmountTarget, value: string): PlanEditorState {
  const amount = parsePlanAmount(value);
  if (amount === null) throw new Error('Enter a nonnegative amount with up to two decimal places.');
  if (target.categoryId === undefined) {
    if (target.expense || amount === 0) throw new Error('Your spending limit must be greater than $0.00.');
    return { ...editor, budget: draftDollars(amount) };
  }
  const category = editor.categories.find(category => category.id === target.categoryId);
  if (!category) throw new Error('This category changed. Cancel this edit and try again.');
  if (target.expense && !category.targets?.some(expense => expense.name === target.expense))
    throw new Error('This expense changed. Cancel this edit and try again.');
  const updated = target.expense ? setExpenseAmount(category, target.expense, amount)
    : { ...category, allocation: draftDollars(amount), targets: scaleTargets(category.targets ?? [], amount) };
  const categories = editor.categories.map(item => item.id === category.id ? updated : item);
  if (categories.some(item => parsePlanAmount(item.allocation) === null) ||
    categories.reduce((sum, item) => sum + BigInt(parsePlanAmount(item.allocation)!), 0n) > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error('These allocations are too large. Enter a smaller amount.');
  return { ...editor, categories };
}

/** Fund the full expense increase from one explicit source, in a single draft update. */
export function moveExpenseIncrease(editor: PlanEditorState, target: PlanAmountTarget, value: string, source: ExpenseAddress): PlanEditorState {
  const destination = editor.categories.find(category => category.id === target.categoryId)?.targets?.find(expense => expense.name === target.expense);
  if (!destination || !Number.isSafeInteger(destination.cents) || destination.cents < 0)
    throw new Error('Choose an expense to move money to.');
  if (source.categoryId === target.categoryId && source.name === target.expense)
    throw new Error('Choose a different expense to move money from.');
  const amount = parsePlanAmount(value);
  const increase = amount === null ? 0 : amount - destination.cents;
  if (amount === null || increase <= 0) throw new Error('Increase this expense amount to move money from another expense.');
  const donor = editor.categories.find(category => category.id === source.categoryId)?.targets?.find(expense => expense.name === source.name);
  if (!donor || !Number.isSafeInteger(donor.cents) || donor.cents < increase)
    throw new Error('The selected expense does not have enough allocated money for this move.');
  // Reduce the source first so the intermediate preview cannot exceed the safe allocation limit.
  const reduced = previewPlanAmount(editor, { categoryId: source.categoryId, expense: source.name }, draftDollars(donor.cents - increase));
  return previewPlanAmount(reduced, target, value);
}

export function allocationError(budget: number, allocations: number[]): string {
  if (!Number.isSafeInteger(budget) || budget <= 0 ||
    allocations.some(amount => !Number.isSafeInteger(amount) || amount < 0)) {
    return 'Enter a valid spending limit and category amounts.';
  }
  const allocated = allocations.reduce((total, amount) => total + amount, 0);
  if (!Number.isSafeInteger(allocated)) return 'Enter valid category amounts.';
  const left = budget - allocated;
  if (left === 0) return '';
  const amount = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(Math.abs(left) / 100);
  return left > 0
    ? `Assign the remaining ${amount} to your categories before saving. Left to assign must be $0.00.`
    : `Reduce allocations by ${amount} before saving. Left to assign must be $0.00.`;
}

export function scaleTargets(targets: Target[], total: number): Target[] {
  if (targets.length === 0) return [];
  const previousTotal = targets.reduce((sum, target) => sum + target.cents, 0);
  const portions = targets.map((target, index) => {
    const exact = previousTotal > 0 ? total * target.cents / previousTotal : total / targets.length;
    return { index, cents: Math.floor(exact), fraction: exact - Math.floor(exact) };
  });
  const remainder = total - portions.reduce((sum, portion) => sum + portion.cents, 0);
  const ranked = [...portions].sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const portion of ranked.slice(0, remainder)) portion.cents += 1;
  return targets.map(({ name }, index) => ({ name, cents: portions[index].cents }));
}

export function setExpenseAmount(category: DraftCategory, name: string, cents: number): DraftCategory {
  const targets = (category.targets ?? []).map(target => target.name === name ? { ...target, cents } : target);
  const total = targets.reduce((sum, target) => sum + BigInt(target.cents), 0n);
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('These expense amounts are too large.');
  return { ...category, targets, allocation: draftDollars(Number(total)) };
}

export function planStartError(editor: PlanEditorState, today = currentDay()) {
  if (editor.mode === 'schedule' && editor.start <= today) return 'Choose a future start date to schedule a budget.';
  if (editor.target?.start === editor.start && editor.target.end && editor.target.end >= today) return '';
  return budgetStartDateError(editor.start, today);
}
