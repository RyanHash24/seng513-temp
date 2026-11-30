import RetryButton from './RetryButton';
import BudgetCategoryOrder from './BudgetCategoryOrder';
import { PlanAmountInput, PlanAmountPreview, type PlanAmountEdit } from './PlanAmountInput';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { budgetCatalogue } from './budgetCatalogue';
import { allocationError, parsePlanAmount, planStartError, previewPlanAmount, type DraftCategory, type PlanAmountTarget, type PlanEditorState } from './budgetEditorState';
import type { BudgetPlan } from './budgetState';
import { budgetStartDateError } from './budgetCycle';
import deleteIcon from './assets/budget/delete.svg';
import downIcon from './assets/budget/chevron-down.svg';
import './BudgetPlanEditor.css';

const dollars = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const cents = (value: string) => Math.round(Number(value) * 100);
const money = (value: number) => dollars.format(value / 100);
const date = (value: string) => new Date(`${value}T00:00:00Z`);

type Account = { id: string; name: string; lastFour: string | null; status: string };
type Props = {
  editor: PlanEditorState;
  accounts: Account[];
  loading: boolean;
  notice?: ReactNode;
  saving: boolean;
  saveBlocked: boolean;
  accountError: string;
  planError: string;
  cycleLabel: string;
  previousPlan: BudgetPlan | null;
  onChange: (changes: Partial<PlanEditorState>) => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onSaveDraft: () => void;
  draftBlocked: boolean;
  onCancel: () => void;
  onConnectAccount: () => void;
  onRetry: () => void;
};

function PlanCollapse({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  return <div className="plan-category-collapse" data-open={open} id={id} aria-hidden={!open} inert={!open}>
    <div className="plan-category-collapse-content">{children}</div>
  </div>;
}

function Modal({ title, wide = false, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLInputElement>('[data-initial-focus]')?.focus();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} className={`plan-dialog${wide ? ' plan-dialog-wide' : ''}`} aria-label={title} onCancel={onClose}>
    {children}
  </dialog>;
}

function StartDateEditor({ value, onApply, onClose }: { value: string; onApply: (value: string) => void; onClose: () => void }) {
  const [month, setMonth] = useState(() => { const selected = date(value); return new Date(Date.UTC(selected.getUTCFullYear(), selected.getUTCMonth(), 1)); });
  const year = month.getUTCFullYear();
  const index = month.getUTCMonth();
  const days = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const today = new Date();
  return <Modal title="Choose a start date" onClose={onClose}>
    <h2>Choose a start date</h2>
    <div className="plan-calendar-heading"><button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(Date.UTC(year, index - 1, 1)))}>‹</button><strong>{monthFormat.format(month)}</strong><button type="button" aria-label="Next month" onClick={() => setMonth(new Date(Date.UTC(year, index + 1, 1)))}>›</button></div>
    <p className="plan-dialog-note" id="plan-start-date-help">Past start dates must have a first monthly period that still includes today. You can also schedule a future budget.</p>
    <div className="plan-calendar">
      {['Su','Mo','Tu','We','Th','Fr','Sa'].map(day => <span className="plan-weekday" key={day}>{day}</span>)}
      {Array.from({ length: month.getUTCDay() }, (_, i) => <span key={`blank-${i}`} />)}
      {Array.from({ length: days }, (_, i) => {
        const day = i + 1;
        const iso = `${year}-${String(index + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const isToday = today.getFullYear() === year && today.getMonth() === index && today.getDate() === day;
        const startError = budgetStartDateError(iso);
        return <button type="button" key={iso} className={iso === value ? 'plan-day-selected' : isToday ? 'plan-day-today' : ''} aria-label={dateFormat.format(date(iso))} aria-pressed={iso === value} disabled={!!startError} title={startError || undefined} aria-describedby="plan-start-date-help" onClick={() => { if (!budgetStartDateError(iso)) { onApply(iso); onClose(); } }}>{day}</button>;
      })}
    </div>
    <button type="button" className="plan-dialog-cancel" onClick={onClose}>Cancel</button>
  </Modal>;
}

function Catalogue({ categories, onChange, onClose, focusCategory }: { categories: DraftCategory[]; onChange: (categories: DraftCategory[]) => void; onClose: () => void; focusCategory?: string }) {
  const [expanded, setExpanded] = useState<string[]>(focusCategory ? [focusCategory] : []);
  function toggleCategory(name: string, selected: boolean) {
    onChange(selected ? [...categories, { id: Math.max(0, ...categories.map(c => c.id)) + 1, name, allocation: '0', targets: [] }] : categories.filter(c => c.name !== name));
  }
  function toggleExpense(name: string, expense: string, selected: boolean) {
    const current = categories.find(c => c.name === name);
    if (!current) {
      onChange([...categories, { id: Math.max(0, ...categories.map(c => c.id)) + 1, name, allocation: '0', targets: [{ name: expense, cents: 0 }] }]);
      return;
    }
    const targets = selected ? [...(current.targets ?? []), { name: expense, cents: current.targets?.length ? 0 : cents(current.allocation) }] : (current.targets ?? []).filter(target => target.name !== expense);
    onChange(categories.map(c => c.id === current.id ? { ...c, targets, allocation: String(targets.reduce((sum, target) => sum + target.cents, 0) / 100) } : c));
  }
  return <Modal title="Choose categories & expenses" wide onClose={onClose}>
    <header className="plan-catalogue-heading"><div><h2>Choose categories &amp; expenses</h2><p className="plan-dialog-note">Build a plan that fits your life, with or without linked accounts.</p></div><button type="button" onClick={onClose}>Close</button></header>
    <div className="plan-catalogue-intro"><span>Select a category, or expand it to choose expenses.</span><strong>Browse all categories</strong></div>
    <div className="plan-catalogue-list">
      {budgetCatalogue.map((category, index) => {
        const selected = categories.find(c => c.name === category.name);
        const open = expanded.includes(category.name);
        const expensesId = `plan-catalogue-expenses-${index}`;
        return <section className="plan-catalogue-category" key={category.name}>
          <header><label><input type="checkbox" checked={!!selected} onChange={event => toggleCategory(category.name, event.currentTarget.checked)} /><span><strong>{category.name}</strong><small>{category.description}</small></span></label><button type="button" className="plan-icon-button" aria-label={`${open ? 'Collapse' : 'Expand'} ${category.name} expenses`} aria-expanded={open} aria-controls={expensesId} onClick={() => setExpanded(current => open ? current.filter(name => name !== category.name) : [...current, category.name])}><img src={downIcon} alt="" /></button></header>
          <PlanCollapse open={open} id={expensesId}><div className="plan-catalogue-expenses">{[...new Set([...category.expenses, 'Other spending'])].map(expense => <label key={expense}><input type="checkbox" checked={!!selected?.targets?.some(t => t.name === expense)} onChange={event => toggleExpense(category.name, expense, event.currentTarget.checked)} /><span>{expense}</span></label>)}</div></PlanCollapse>
        </section>;
      })}
    </div>
    <footer className="plan-catalogue-footer"><div><p>Selections are added to this draft. Save the plan to keep them.</p><p className="plan-dialog-note">Savings, transfers and credit card payments stay outside spending categories.</p></div><button type="button" className="plan-primary" onClick={onClose}>Done</button></footer>
  </Modal>;
}

export default function BudgetPlanEditor({ editor, accounts, loading, notice, saving, saveBlocked, accountError, planError, cycleLabel, previousPlan, onChange, onSave, onSaveDraft, draftBlocked, onCancel, onConnectAccount, onRetry }: Props) {
  const [overlay, setOverlay] = useState<'date' | 'catalogue' | null>(null);
  const [focusCategory, setFocusCategory] = useState<string>();
  const [amountDraft, setAmountEdit] = useState<PlanAmountEdit | null>(null);
  const [collapsed, setCollapsed] = useState<number[]>([]);
  const editedCategory = editor.categories.find(category => category.id === amountDraft?.categoryId);
  const originalAmount = amountDraft?.categoryId === undefined ? parsePlanAmount(editor.budget)
    : amountDraft.expense ? editedCategory?.targets?.find(target => target.name === amountDraft.expense)?.cents
    : parsePlanAmount(editedCategory?.allocation ?? '');
  const proposedAmount = amountDraft ? parsePlanAmount(amountDraft.value) : null;
  // Keep the raw text (including a trailing decimal) while hiding unchanged previews.
  const amountEdit = amountDraft && proposedAmount !== null && proposedAmount === originalAmount ? null : amountDraft;
  const budget = cents(editor.budget) || 0;
  const allocated = editor.categories.reduce((sum, category) => sum + (cents(category.allocation) || 0), 0);
  const left = budget - allocated;
  const startError = planStartError(editor);
  const validationError = startError || allocationError(cents(editor.budget), editor.categories.map(category => cents(category.allocation)));
  const saveError = planError || (amountEdit ? 'Apply or cancel your amount edit before saving.' : validationError);
  const disabled = !!amountEdit || !!validationError || loading || saving || saveBlocked || !!accountError;
  const selectedDate = date(editor.start);
  const titles = { create: 'Create your monthly plan', edit: 'Edit your monthly plan', schedule: 'Schedule a future budget' };
  function updateCategory(category: DraftCategory) { onChange({ categories: editor.categories.map(c => c.id === category.id ? category : c) }); }
  function applyPreview(next: PlanEditorState) {
    onChange({ budget: next.budget, categories: next.categories });
    setAmountEdit(null);
  }
  function applyAmount() {
    if (!amountEdit) return;
    try { applyPreview(previewPlanAmount(editor, amountEdit, amountEdit.value)); }
    catch { /* The inline preview explains why this amount cannot be applied. */ }
  }
  const amountInputProps = { edit: amountDraft, pending: !!amountEdit, onEdit: setAmountEdit, onApply: applyAmount, onCancel: () => setAmountEdit(null) };
  function amountPreview(target: PlanAmountTarget) {
    return amountEdit && amountEdit.categoryId === target.categoryId && amountEdit.expense === target.expense
      ? <PlanAmountPreview editor={editor} edit={amountEdit} onApply={applyPreview} onCancel={() => setAmountEdit(null)} /> : null;
  }
  function openCatalogue(name?: string) { setFocusCategory(name); setOverlay('catalogue'); }
  return <div className="budgets-page plan-editor" inert={saving} aria-busy={saving}>
    <header className="plan-editor-heading"><div><button type="button" className="plan-back" onClick={onCancel}>← Back to Budget</button><h1>{titles[editor.mode]}</h1><p>Choose a spending limit and assign it to your categories.</p></div><span className="plan-month">{monthFormat.format(selectedDate)}</span></header>
    {notice}
    <form id="budget-plan-form" onSubmit={event => { if (amountEdit) event.preventDefault(); else onSave(event); }}>
      <div className="plan-editor-columns">
        <div className="plan-editor-stack">
          <button type="button" className="plan-panel plan-start-card" onClick={() => setOverlay('date')}><span>Plan start date · Change</span><strong>{dateFormat.format(selectedDate)}</strong><small>{cycleLabel}</small></button>
          <section className="plan-panel plan-accounts-card" aria-labelledby="plan-account-title">
            <h2 id="plan-account-title">Accounts included in this budget</h2><p>Only posted purchases and refunds from selected accounts count. Transfers and credit-card payments are excluded.</p>
            {accountError ? <p role="alert">{accountError} <RetryButton onClick={onRetry} loading={loading} loadingLabel="Loading accounts…">Try again</RetryButton></p> : loading ? <p role="status">Loading your accounts…</p> : accounts.length ? <div className="plan-account-options">{accounts.map(account => <label key={account.id}><input type="checkbox" checked={editor.accountIds.includes(account.id)} disabled={account.status !== 'Connected' && !editor.accountIds.includes(account.id)} onChange={event => onChange({ accountIds: event.currentTarget.checked ? [...editor.accountIds, account.id] : editor.accountIds.filter(id => id !== account.id) })} /><span>{account.name}{account.lastFour && ` · •${account.lastFour}`}<small>{account.status === 'Connected' ? 'Connected' : 'Reconnection needed'}</small></span></label>)}</div> : <div className="plan-no-accounts"><strong>No accounts connected</strong><p>Connect an account to choose which spending counts toward this plan.</p><button type="button" className="plan-text-button" onClick={onConnectAccount}>Connect an account</button></div>}
            <p>Your spending limit is independent of income. You can plan before connecting an account.</p>
          </section>
          <section className="plan-panel plan-budget-card plan-budget-amount-card"><div><h2>Budget amount</h2><p>Your spending limit for this month. This does not change or estimate your income.</p></div><PlanAmountInput value={editor.budget} label="Budget amount" target={{}} {...amountInputProps} />{amountPreview({})}</section>
          <section className="plan-panel plan-repeat-card"><label><input type="checkbox" checked={editor.autoRepeat !== false} onChange={event => onChange({ autoRepeat: event.target.checked })} /><span><strong>Automatically repeat this budget each month</strong><small>Reuse these amounts, categories and accounts. Each period calculates its own spending. A scheduled plan takes over on its start date.</small></span></label></section>
          <section className="plan-categories" aria-labelledby="plan-categories-title">
            <header className="plan-section-heading"><div><h2 id="plan-categories-title">Standard categories</h2><p>Expand a category to manage its expenses.</p></div><button type="button" className="plan-text-button" disabled={!previousPlan || !!amountEdit} aria-describedby="plan-copy-note" title={!previousPlan ? 'No saved plan is available to copy' : 'Copy the spending limit, categories and expense amounts from your saved plan'} onClick={() => previousPlan && onChange({ budget: String(previousPlan.budget / 100), autoRepeat: previousPlan.autoRepeat !== false, categories: previousPlan.categories.map(c => ({ ...c, allocation: String(c.allocation / 100), targets: c.targets ?? (c.subcategory ? [{ name: c.subcategory, cents: c.allocation }] : []) })) })}>Restore saved amounts</button></header><p id="plan-copy-note" className="plan-copy-note">{previousPlan ? 'Copies the spending limit, categories and expense amounts from your saved plan into this draft.' : 'Save your first plan to reuse its spending limit, categories and expense amounts.'}</p>
            <BudgetCategoryOrder key={editor.categories.map(c => c.id).join(',')} categories={editor.categories} onApply={ordered => onChange({ categories: ordered.map(item => editor.categories.find(c => c.id === item.id)!) })} />
            {editor.categories.length === 0 && <p className="plan-categories-empty">Add categories to start assigning your budget.</p>}
            {editor.categories.map(category => {
              const open = !collapsed.includes(category.id);
              return <section key={category.id} className="plan-category-card">
                <header><button type="button" className="plan-category-name" disabled={amountEdit?.categoryId === category.id} aria-expanded={open} aria-controls={`plan-expenses-${category.id}`} onClick={() => setCollapsed(current => open ? [...current, category.id] : current.filter(id => id !== category.id))}><strong>{category.name}</strong><small>Monthly budget</small></button><PlanAmountInput value={category.allocation} label={`${category.name} allocation`} target={{ categoryId: category.id }} {...amountInputProps} /><button type="button" className="plan-icon-button" disabled={!!amountEdit} aria-label={`Remove ${category.name}`} onClick={() => onChange({ categories: editor.categories.filter(c => c.id !== category.id) })}><img src={deleteIcon} alt="" /></button><button type="button" className="plan-icon-button" disabled={amountEdit?.categoryId === category.id} aria-label={`${open ? 'Collapse' : 'Expand'} ${category.name}`} aria-expanded={open} aria-controls={`plan-expenses-${category.id}`} onClick={() => setCollapsed(current => open ? [...current, category.id] : current.filter(id => id !== category.id))}><img src={downIcon} alt="" /></button></header>
                {amountPreview({ categoryId: category.id })}
                <PlanCollapse open={open} id={`plan-expenses-${category.id}`}><div className="plan-expenses">{category.targets?.map(target => <div className="plan-expense-item" key={target.name}><div className="plan-expense-row"><span>{target.name}</span><PlanAmountInput value={String(target.cents / 100)} label={`${category.name} — ${target.name} amount`} target={{ categoryId: category.id, expense: target.name }} {...amountInputProps} /><button type="button" className="plan-icon-button" disabled={!!amountEdit} aria-label={`Remove ${target.name} from ${category.name}`} onClick={() => { const targets = (category.targets ?? []).filter(t => t.name !== target.name); updateCategory({ ...category, targets, allocation: String(targets.reduce((sum, t) => sum + t.cents, 0) / 100) }); }}><img src={deleteIcon} alt="" /></button></div>{amountPreview({ categoryId: category.id, expense: target.name })}</div>)}<button type="button" className="plan-text-button plan-add-expense" disabled={!!amountEdit} onClick={() => openCatalogue(category.name)}>+ Add expense</button></div></PlanCollapse>
              </section>;
            })}
            <button type="button" className="plan-add-category" disabled={!!amountEdit} onClick={() => openCatalogue()}>+ Add category</button>
            <div className="plan-total"><small>Your categories</small><span>Total planned <strong>{money(allocated)}</strong></span></div>
          </section>
        </div>
        <aside className="plan-editor-aside" aria-labelledby="plan-glance-title" tabIndex={0}><section className={`plan-panel plan-glance${left < 0 ? ' plan-overallocated' : ''}`} aria-labelledby="plan-glance-title"><h2 id="plan-glance-title">Your plan at a glance</h2><div className="plan-unassigned" aria-live="polite"><span>LEFT TO ASSIGN</span><strong>{money(left)}</strong><p>{left < 0 ? `Reduce allocations by ${money(-left)}.` : budget <= 0 ? 'Set your spending limit to get started.' : left === 0 ? 'Every dollar is assigned.' : 'Assign this amount to your categories.'}</p></div><div className="plan-glance-totals"><p><span>Budget amount</span><strong>{money(budget)}</strong></p><p><span>Planned spending</span><strong>{money(allocated)}</strong></p></div></section><p className="plan-guidance">Category totals include their expenses. Add categories to make this plan your own.</p></aside>
      </div>
      <footer className="plan-panel plan-save-footer"><div><p>Changes apply to {monthFormat.format(selectedDate)}</p><small>Your recorded transactions stay as they are.</small>{saveError && <p id="plan-save-error" className="plan-error" role="alert">{saveError}</p>}</div><button type="button" onClick={onCancel}>Cancel</button><button type="button" disabled={saving || draftBlocked || !!amountEdit} onClick={onSaveDraft}>Save draft</button><button type="submit" className="plan-primary" disabled={disabled} aria-describedby={saveError ? 'plan-save-error' : undefined}>{saving ? 'Saving…' : editor.mode === 'edit' ? 'Save changes' : editor.mode === 'schedule' ? 'Schedule budget' : 'Create budget'}</button></footer>
    </form>
    {overlay === 'date' && <StartDateEditor value={editor.start} onApply={start => onChange({ start })} onClose={() => setOverlay(null)} />}
    {overlay === 'catalogue' && <Catalogue categories={editor.categories} onChange={categories => onChange({ categories })} focusCategory={focusCategory} onClose={() => setOverlay(null)} />}
  </div>;
}
