import { useState } from 'react';
import { moveExpenseIncrease, parsePlanAmount, previewPlanAmount, type PlanAmountTarget, type PlanEditorState } from './budgetEditorState';

export type PlanAmountEdit = PlanAmountTarget & { label: string; value: string };
const money = (value: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(value / 100);
const sameTarget = (a: PlanAmountTarget, b: PlanAmountTarget) => a.categoryId === b.categoryId && a.expense === b.expense;

export function PlanAmountInput({ value, label, target, edit, pending, onEdit, onApply, onCancel }: {
  value: string; label: string; target: PlanAmountTarget; edit: PlanAmountEdit | null;
  pending: boolean;
  onEdit: (edit: PlanAmountEdit) => void; onApply: () => void; onCancel: () => void;
}) {
  const active = edit !== null && sameTarget(edit, target);
  const amount = active ? parsePlanAmount(edit.value) : null;
  return <label className="plan-inline-amount"><span aria-hidden="true">$</span><input type="text" inputMode="decimal" aria-label={`${label} in CAD`}
    value={active ? edit.value : value} disabled={pending && !active}
    aria-describedby={active && pending ? 'plan-amount-impact' : undefined} aria-invalid={active && pending && (amount === null || (target.categoryId === undefined && amount === 0))}
    onFocus={event => event.currentTarget.select()}
    onChange={event => onEdit({ ...target, label, value: event.currentTarget.value.replace(/[$,]/g, '') })}
    onKeyDown={event => {
      if (event.key === 'Enter') { event.preventDefault(); if (active) onApply(); }
      if (event.key === 'Escape' && active) { event.preventDefault(); event.stopPropagation(); onCancel(); }
    }} /></label>;
}

function remaining(editor: PlanEditorState) {
  const budget = parsePlanAmount(editor.budget);
  const allocations = editor.categories.map(category => parsePlanAmount(category.allocation));
  if (budget === null || allocations.some(value => value === null)) return null;
  return budget - allocations.reduce<number>((sum, value) => sum + value!, 0);
}

export function PlanAmountPreview({ editor, edit, onApply, onCancel }: {
  editor: PlanEditorState; edit: PlanAmountEdit; onApply: (next: PlanEditorState) => void; onCancel: () => void;
}) {
  const [source, setSource] = useState('');
  let next: PlanEditorState | null = null;
  let error = '';
  try { next = previewPlanAmount(editor, edit, edit.value); }
  catch (cause) { error = cause instanceof Error ? cause.message : 'Review this amount.'; }
  const category = editor.categories.find(category => category.id === edit.categoryId);
  const expense = category?.targets?.find(expense => expense.name === edit.expense);
  const amount = parsePlanAmount(edit.value);
  const increase = amount !== null && expense ? amount - expense.cents : 0;
  const sources = editor.categories.flatMap(category => (category.targets ?? []).filter(expense =>
    !(category.id === edit.categoryId && expense.name === edit.expense) && expense.cents > 0
  ).map(expense => ({ categoryId: category.id, name: expense.name, category: category.name, cents: expense.cents })));
  const donor = sources.find(item => JSON.stringify([item.categoryId, item.name]) === source);
  let funded: PlanEditorState | null = null;
  let moveError = '';
  if (donor && next && increase > 0) {
    try { funded = moveExpenseIncrease(editor, edit, edit.value, donor); }
    catch (cause) { moveError = cause instanceof Error ? cause.message : 'Unable to move this amount.'; }
  }
  const balance = next ? remaining(next) : null;
  const fundedBalance = funded ? remaining(funded) : null;
  const updatedCategory = next?.categories.find(item => item.id === edit.categoryId);
  const balanceText = (value: number | null) => value === null ? 'Set a valid spending limit to check your balance.'
    : value < 0 ? `${money(-value)} overallocated. Rebalance before saving.`
    : value > 0 ? `${money(value)} left to assign. Assign it before saving.` : '$0.00 left to assign. Your plan is balanced.';

  return <section className="plan-amount-preview" aria-label={`${edit.label} impact preview`}>
    <div id="plan-amount-impact" aria-live="polite"><strong>Preview this change</strong>
      {error ? <p className="plan-error">{error}</p> : <>
        <p>{category && updatedCategory ? `${category.name} total ${money(parsePlanAmount(category.allocation) ?? 0)} → ${money(parsePlanAmount(updatedCategory.allocation) ?? 0)}`
          : `Spending limit ${money(parsePlanAmount(editor.budget) ?? 0)} → ${money(amount!)}`}</p>
        <p className={balance !== null && balance < 0 ? 'plan-error' : ''}>{balanceText(balance)}</p>
        {category && !edit.expense && !!category.targets?.length && <p>Expense amounts will be adjusted proportionally.</p>}
        <p className="plan-amount-hint">Apply to update your draft. Enter applies; Escape cancels.</p>
      </>}
    </div>
    {next && increase > 0 && <div className="plan-move-money">
      <label><span>Move {money(increase)} from another expense</span><select aria-label="Move money from" value={source} onChange={event => setSource(event.currentTarget.value)}>
        <option value="">Choose an expense</option>{sources.map(item => <option key={JSON.stringify([item.categoryId, item.name])}
          value={JSON.stringify([item.categoryId, item.name])}>{item.category} · {item.name} — {money(item.cents)} allocated</option>)}
      </select></label>
      {!sources.length && <p>No other expenses have money allocated. You can apply this amount and rebalance your plan manually.</p>}
      {moveError && <p className="plan-error" role="alert">{moveError}</p>}
      {funded && donor && <div aria-live="polite"><strong>After moving money</strong><p>{donor.name} {money(donor.cents)} → {money(donor.cents - increase)}. {expense!.name} {money(expense!.cents)} → {money(amount!)}.</p>
        {editor.categories.filter(item => item.id === edit.categoryId || item.id === donor.categoryId).map(item => <p key={item.id}>
          {item.name} total {money(parsePlanAmount(item.allocation) ?? 0)} → {money(parsePlanAmount(funded!.categories.find(updated => updated.id === item.id)!.allocation) ?? 0)}
        </p>)}
        <p>{balanceText(fundedBalance)}</p></div>}
      <button type="button" className="plan-primary" disabled={!funded} onClick={() => funded && onApply(funded)}>Move money and apply</button>
    </div>}
    <div className="plan-amount-actions"><button type="button" className="plan-primary" disabled={!next} onClick={() => next && onApply(next)}>Apply amount</button>
      <button type="button" onClick={onCancel}>Cancel amount edit</button></div>
  </section>;
}
