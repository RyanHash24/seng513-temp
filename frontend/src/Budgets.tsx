import { requestError } from './requestError';
import BudgetCategoryOrder from './BudgetCategoryOrder';
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { SavedBudget, BudgetVersion } from "./useBudgetPlan";
import type { useSavedAccounts } from "./useSavedAccounts";
import { useBudgetSpending } from "./useBudgetSpending";
import { currentDay, type BudgetPlan as Plan, type BudgetCategory as Category, type Target } from "./budgetState";
import BudgetEmptyState from "./BudgetEmptyState";
import BudgetLoadError from "./BudgetLoadError";
import BudgetScheduledState from "./BudgetScheduledState";
import { getPlanCycle, getBudgetCycle as getCycle } from "./budgetCycle";
import BudgetPlanEditor from "./BudgetPlanEditor";
import BudgetSpendingCategories from "./BudgetSpendingCategories";
import BudgetRefreshButton from "./BudgetRefreshButton";
import { spendingInCycle, type BudgetSpendingEntry as SpendingEntry } from "./budgetSpendingData";
import { allocationError, planStartError, scaleTargets, type PlanEditorState } from "./budgetEditorState";
import "./Budgets.css";

import BudgetHistory from './BudgetHistory';
import MonthlyBudgetReport from "./MonthlyBudgetReport";

const currency = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
});

const dateFormat = new Intl.DateTimeFormat("en-CA", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function money(cents: number) {
  return currency.format(cents / 100);
}

function toCents(value: string) {
  return Math.round(Number(value) * 100);
}

function parseDate(value: string) {
  return new Date(`${value}T00:00:00Z`);
}

function totalSpent(entries: SpendingEntry[]) {
  return entries.reduce((sum, entry) => sum + entry.amount, 0);
}

function getTargets(category: Category): Target[] {
  if (category.targets) return category.targets;
  return category.subcategory
    ? [{ name: category.subcategory, cents: category.allocation }]
    : [];
}

const styles = `
  .budgets-page .budget-plan-heading,
  .budgets-page .budget-plan-actions,
  .budgets-page .budget-plan-row,
  .budgets-page .budget-plan-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .budget-plan-heading,
  .budget-plan-summary,
  .budget-plan-fields {
    margin-bottom: 24px;
  }

  .budget-plan-heading,
  .budget-plan-actions,
  .budget-plan-footer {
    flex-wrap: wrap;
  }

  .budgets-page .budget-plan-note {
    margin-top: 8px;
    color: var(--budget-muted);
    font-size: 14px;
    line-height: 1.5;
  }

  .budget-plan-amount {
    display: block;
    margin-top: 8px;
    font-size: clamp(24px, 4vw, 32px);
    overflow-wrap: anywhere;
  }

  .budget-plan-columns {
    display: grid;
    grid-template-columns: minmax(0, 7fr) minmax(220px, 3fr);
    align-items: start;
    gap: 24px;
  }

  .budget-plan-stack { display: grid; gap: 16px; min-width: 0; }
  .budget-plan-stack .budget-report { margin-top: 0; }

  .budget-plan-fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
    gap: 16px;
  }

  .budget-plan-fields label,
  .budget-plan-picker label {
    display: grid;
    gap: 8px;
  }

  .budget-plan-fields input,
  .budget-plan-table input,
  .budget-plan-picker select,
  .budget-plan-subcategories select {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: 8px 12px;
    border: 1px solid var(--budget-border);
    border-radius: 8px;
    background: var(--budget-background);
    color: var(--budget-text);
    font: inherit;
  }

  .budget-plan-accounts { min-inline-size: 0; margin: 0 0 24px; }
  .budget-plan-accounts legend { padding: 0 6px; font-weight: 600; }
  .budget-plan-accounts label {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 40px;
  }
  .budget-plan-accounts input { accent-color: var(--budget-green); }
  .budget-plan-accounts input:disabled + span { color: var(--budget-muted); }

  .budget-plan-picker,
  .budget-plan-subcategories { display: grid; gap: 8px; }
  .budget-plan-picker label { font-size: 14px; }
  .budget-plan-subcategories { margin-top: 8px; font-weight: 400; }
  .budget-plan-subcategories select { min-height: 36px; padding: 6px 8px; }

  .budget-plan-targets {
    display: grid;
    gap: 6px;
    padding: 0;
    margin: 8px 0;
    list-style: none;
    color: var(--budget-muted);
    font-size: 13px;
  }

  .budget-plan-subcategories li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .budgets-page .budget-plan-subcategories button {
    min-height: 32px;
    padding: 4px 8px;
    font-size: 12px;
  }

  .budget-plan-table-wrap { overflow-x: auto; }
  .budget-plan-table {
    width: 100%;
    min-width: 460px;
    border-collapse: collapse;
    text-align: left;
    font-size: 14px;
  }

  .budget-plan-table :is(th, td) {
    padding: 10px 8px;
    border-bottom: 1px solid var(--budget-border);
  }
  .budget-plan-table input { min-width: 100px; }

  .budget-plan-category { padding: 12px 0; }
  .budget-plan-category + .budget-plan-category { border-top: 1px solid var(--budget-border); }
  .budget-plan-category summary { cursor: pointer; }
  .budget-plan-row { list-style: none; }
  .budget-plan-row::-webkit-details-marker { display: none; }
  .budget-plan-over { background: var(--budget-red); }

  .budget-plan-transactions { margin: 12px 0; padding-inline-start: 12px; }
  .budget-plan-transactions details { border-top: 1px solid var(--budget-border); padding: 8px 0; }
  .budget-plan-transactions ul { list-style: none; padding: 0; margin: 8px 0; }
  .budget-plan-transactions li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
  }
  .budget-plan-transactions small { display: block; color: var(--budget-muted); }

  .budget-plan-donut {
    display: grid;
    place-items: center;
    width: 152px;
    max-width: 100%;
    aspect-ratio: 1;
    border-radius: 50%;
    margin: 20px auto;
  }

  .budget-plan-donut strong {
    display: grid;
    place-items: center;
    width: 76%;
    aspect-ratio: 1;
    border-radius: inherit;
    background: var(--budget-surface);
  }

  .budget-plan-legend {
    display: grid;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 14px;
  }

  .budget-plan-legend li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
  }

  .budget-plan-swatch { width: 10px; height: 10px; border-radius: 2px; }

  .budget-plan-footer {
    position: sticky;
    bottom: 12px;
    z-index: 1;
    margin-top: 24px;
  }

  .budget-plan-footer .budget-report-button { margin: 0; }
  .budgets-page .budget-plan-footer button:disabled { cursor: not-allowed; }
  .budgets-page .budget-plan-error { margin-top: 8px; color: var(--budget-red); }

  @media (max-width: 900px) {
    .budget-plan-columns { grid-template-columns: minmax(0, 1fr); }
  }
`;

function PercentBar({ spent, limit }: { spent: number; limit: number }) {
  const percent = limit > 0 ? Math.max(0, (spent / limit) * 100) : spent > 0 ? Infinity : 0;
  let className = "budget-progress-fill";

  if (percent > 100) {
    className += " budget-plan-over";
  } else if (percent >= 80) {
    className += " budget-progress-warning";
  }

  return (
    <div className="budget-progress" aria-hidden="true">
      <div className={className} style={{ width: `${Math.min(percent, 100)}%` }} />
    </div>
  );
}

function SpendingChart({ entries }: { entries: SpendingEntry[] }) {
  const total = totalSpent(entries);
  const groups = Array.from(new Set(entries.map(entry => entry.name)), (name, index) => ({
    id: name, name, amount: totalSpent(entries.filter(entry => entry.name === name)),
    color: ['#61d98f', '#37b84c', '#849b90', '#71b8ce', '#dba868', '#a2a4df'][index % 6],
  }));
  const positiveTotal = groups.reduce((sum, group) => sum + Math.max(0, group.amount), 0);
  const { stops } = groups.filter(group => group.amount > 0).reduce((chart, { amount, color }) => {
    const cumulative = chart.cumulative + amount;
    return {
      cumulative,
      stops: [...chart.stops, `${color} ${(chart.cumulative / positiveTotal) * 100}% ${(cumulative / positiveTotal) * 100}%`],
    };
  }, { cumulative: 0, stops: [] as string[] });

  return (
    <section className="budget-panel">
      <h3>Spending breakdown</h3>
      {total > 0 ? (
        <>
          <div
            className="budget-plan-donut"
            style={{ background: `conic-gradient(${stops.join(", ")})` }}
            aria-hidden="true"
          >
            <strong>{money(total)}</strong>
          </div>
        </>
      ) : (
        <p className="budget-plan-note">{total < 0 ? `${money(-total)} in net refunds this cycle.` : 'No net spending this cycle.'}</p>
      )}
      {groups.some(group => group.amount < 0) && total > 0 && <p className="budget-plan-note">The chart shows categories with net spending. Refunds are included in the totals below.</p>}
      {groups.length > 0 && <ul className="budget-plan-legend">
        {groups.map(({ id, name, amount, color }) => <li key={id}>
          <span className="budget-plan-swatch" style={{ background: color }} aria-hidden="true" />
          <span>{name}</span><span>{money(amount)}</span>
        </li>)}
      </ul>}
    </section>
  );
}

function CancelScheduledBudget({ plan, busy, error, onKeep, onConfirm }: {
  plan: Plan; busy: boolean; error: string; onKeep: () => void; onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} className="budget-cancel-schedule" aria-label="Cancel scheduled budget" onCancel={event => { event.preventDefault(); if (!busy) onKeep(); }}>
    <h3>Cancel this scheduled budget?</h3><p>{getPlanCycle(plan).label}. Your current budget stays in place. If auto-repeat is on, it continues.</p>
    <button type="button" disabled={busy} onClick={onKeep}>Keep scheduled budget</button>
    <button type="button" disabled={busy} onClick={onConfirm}>{busy ? 'Cancelling…' : 'Confirm cancellation'}</button>
    {error && <p role="alert">{error}</p>}
  </dialog>;
}

type Editor = PlanEditorState & { base: BudgetVersion; imported: boolean; draftId?: string };

export default function Budgets({ userId, savedBudget, savedAccounts, canDownloadReports, onViewPlans, initialCreate = false, onConnectAccount, onEditorModeChange }: {
  userId: string; canDownloadReports: boolean; onViewPlans: () => void;
  savedBudget: SavedBudget; savedAccounts: ReturnType<typeof useSavedAccounts>; initialCreate?: boolean; onConnectAccount: () => void; onEditorModeChange?: (mode: Editor["mode"] | null) => void;
}) {
  const today = currentDay();
  const { accounts, status, loading, error, reload } = savedAccounts;
  const budgetAccounts = accounts.filter(account => account.currency === 'CAD' &&
    ['cash', 'chequing', 'savings', 'credit_card'].includes(account.accountType)).map(account => ({
    id: account.id, name: account.name, lastFour: account.mask,
    status: account.connectionStatus === 'connected' ? 'Connected' : 'Reconnect',
  }));
  const connectedIds = budgetAccounts.filter(account => account.status === 'Connected').map(account => account.id);
  const { snapshot, legacy } = savedBudget;
  const plan = snapshot?.plan ?? null;
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [editor, setEditor] = useState<Editor | null>(() => initialCreate && snapshot && !plan && !legacy && !snapshot.draft
    ? { mode: 'create', start: today, budget: '', categories: [], accountIds: connectedIds, base: { revision: snapshot.revision, environment: snapshot.environment }, imported: false } : null);
  const [planError, setPlanError] = useState("");
  const [cancelPlan, setCancelPlan] = useState<Plan | null>(null);

  useEffect(() => { onEditorModeChange?.(editor?.mode ?? null); }, [editor?.mode, onEditorModeChange]);

  const cycle = plan ? getPlanCycle(plan) : null;
  const selectedIds = plan?.accountIds ?? connectedIds;
  const hasUnavailableAccount = selectedIds.some((id) => !connectedIds.includes(id));
  const spending = useBudgetSpending(status?.environment, selectedIds,
    cycle && !cycle.scheduled ? cycle.firstDay.toISOString().slice(0, 10) : '', today);
  // Keep saved history from accounts that need reconnection; reconnecting does not erase spending.
  const entries = cycle ? spendingInCycle(spending.entries, selectedIds.filter(id => budgetAccounts.some(account => account.id === id)),
    cycle.firstDay.toISOString().slice(0, 10), cycle.nextStart.toISOString().slice(0, 10), today, cycle.scheduled) : [];
  const spent = totalSpent(entries);
  const extraNames = [...new Set(entries.map(entry => entry.name))].filter(name => !plan?.categories.some(category => category.name.toLowerCase() === name.toLowerCase()));
  const displayCategories = [...(plan?.categories ?? []), ...extraNames.map((name, index) => ({ id: -index - 1, name, allocation: 0 }))];

  function openEditor(mode: Editor["mode"], imported = false, selected = plan) {
    if (!snapshot) return;
    const existing = imported ? legacy : mode === 'edit' || mode === 'schedule' ? selected : null;
    const target = mode === 'edit' && selected?.id ? { id: selected.id, start: selected.start, end: selected.end } : undefined;
    const last = snapshot.scheduledPlans.at(-1);
    const nextStart = last?.end ? new Date(Date.parse(last.end) + 86400000).toISOString().slice(0, 10)
      : cycle ? cycle.nextStart.toISOString().slice(0, 10) : new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);

    setEditor({
      mode, base: { revision: snapshot.revision, environment: snapshot.environment }, imported,
      start: mode === 'schedule' ? nextStart : target?.start ?? existing?.start ?? today,
      target, autoRepeat: selected?.autoRepeat !== false,
      budget: existing ? String(existing.budget / 100) : "",
      accountIds: existing?.accountIds ?? connectedIds,
      categories: existing?.categories.map((category) => ({
        ...category,
        allocation: String(category.allocation / 100),
        targets: getTargets(category),
      })) ?? [],
    });
    setPlanError("");
  }

  function updateEditor(changes: Partial<PlanEditorState>) {
    setEditor((current) => current ? { ...current, ...changes } : current);
    setPlanError("");
  }

  async function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || savingRef.current || !snapshot) return;

    const budget = toCents(editor.budget);
    const categories = editor.categories.map(({ id, name, allocation, targets }) => {
      const cents = toCents(allocation);
      return {
        id,
        name,
        allocation: cents,
        targets: Number.isSafeInteger(cents) && cents >= 0
          ? scaleTargets(targets ?? [], cents)
          : [],
      };
    });
    const error = planStartError(editor) || allocationError(budget, categories.map(category => category.allocation));
    if (!editor.start || error || loading) {
      setPlanError(error || "Enter a valid start date and wait for your accounts to finish loading.");
      return;
    }

    const accountIds = editor.accountIds;
    const nextPlan: Plan = { start: editor.start, budget, categories, accountIds, autoRepeat: editor.autoRepeat !== false };
    savingRef.current = true;
    setSaving(true);
    try {
      await savedBudget.save(nextPlan, editor.base, editor.imported, editor.draftId, editor.mode, editor.target);
      setEditor(null);
      setPlanError("");
    } catch (cause) {
      setPlanError(requestError(cause, 'Unable to confirm your budget was saved.'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function changeDraft(discard = false) {
    if (!snapshot || savingRef.current) return;
    const startError = !discard && editor ? planStartError(editor) : '';
    if (startError) { setPlanError(startError); return; }
    savingRef.current = true;
    setSaving(true);
    try {
      if (discard && snapshot.draft) await savedBudget.writeDraft(snapshot, snapshot.draft.id);
      else if (editor) await savedBudget.writeDraft(editor.base, editor.draftId ?? null, editor);
      setPlanError('');
      setEditor(null);
    } catch (cause) { setPlanError(requestError(cause, 'Unable to update your saved draft.')); }
    finally { setSaving(false); savingRef.current = false; }
  }
  const retryNotice = savedBudget.error && <BudgetLoadError error={savedBudget.error} onRetry={savedBudget.reload} loading={savedBudget.refreshing} />;
  const budgetLoadHeading = <header className="budget-empty-heading"><h1>Your monthly budget</h1><p>Your spending plan and category allocations.</p></header>;
  if (!snapshot) return <div className="budgets-page">{budgetLoadHeading}{retryNotice || <p role="status">Loading your budget…</p>}</div>;

  const stale = editor && (editor.base.revision !== snapshot.revision || editor.base.environment !== snapshot.environment || (editor.draftId && editor.draftId !== snapshot.draft?.id));
  const missingIds = editor?.accountIds.filter(id => !budgetAccounts.some(account => account.id === id)) ?? [];
  const editorNotice = <>
    {stale && <section className="budget-panel" role="status">
      <p>The saved plan or draft changed on another device.</p>
      {editor.draftId && snapshot.draft?.id === editor.draftId && plan && editor.base.environment === snapshot.environment &&
        <><p>The latest plan starts {dateFormat.format(parseDate(plan.start))} with a limit of {money(plan.budget)}.</p>
          <button type="button" onClick={() => setEditor({ ...editor, base: { revision: snapshot.revision, environment: snapshot.environment } })}>Keep draft and review changes</button></>}
      {snapshot.draft && editor.draftId !== snapshot.draft.id && <button type="button" onClick={() => setEditor(null)}>Return to saved draft</button>}
      <button type="button" onClick={() => openEditor(plan ? 'edit' : 'create')}>Reopen latest plan</button>
    </section>}
    {editor && !editor.draftId && snapshot.draft && <p className="budget-panel">You already have a saved draft. Return to Budget to continue or discard it.</p>}
    {!loading && !error && editor && missingIds.length > 0 && <section className="budget-panel" role="alert">
      <p>This draft includes {missingIds.length} unavailable {missingIds.length === 1 ? 'account' : 'accounts'}.</p>
      <button type="button" onClick={() => updateEditor({ accountIds: editor.accountIds.filter(id => !missingIds.includes(id)) })}>Remove unavailable accounts from this draft</button>
    </section>}
  </>;
  if (editor) return <BudgetPlanEditor notice={editorNotice}
    saving={saving} saveBlocked={!!stale || missingIds.length > 0} editor={editor} accounts={budgetAccounts} loading={loading}
    accountError={status?.configured === false && editor.accountIds.length === 0 ? '' : error}
    planError={planError} cycleLabel={editor.target?.start === editor.start && editor.target.end ? getPlanCycle({ start: editor.start, end: editor.target.end } as Plan).label : getCycle(editor.start, editor.start).label} previousPlan={snapshot.scheduledPlans.find(item => item.id === editor.target?.id) ?? plan ?? snapshot.previousPlan}
    onSaveDraft={() => void changeDraft()} draftBlocked={!!stale || !!planStartError(editor) || (!!snapshot.draft && !editor.draftId)}
    onChange={updateEditor} onSave={savePlan} onCancel={() => setEditor(null)}
    onConnectAccount={onConnectAccount} onRetry={reload}
  />;

  if (retryNotice) return <div className="budgets-page">{budgetLoadHeading}{retryNotice}</div>;
  const draft = snapshot.draft;
  const draftNotice = draft && <section className="budget-panel budget-draft-notice" aria-label="Saved budget draft">
    <h3>Saved budget draft</h3>
    <p>{draft.baseRevision === snapshot.revision ? 'Continue where you left off.' : 'Your published plan changed since this draft was saved. Review the latest plan before applying changes.'}</p>
    <button type="button" disabled={saving} onClick={() => {
      setPlanError('');
      setEditor({ ...draft.editor, base: { revision: draft.baseRevision, environment: snapshot.environment }, draftId: draft.id });
    }}>Continue draft</button>
    <button type="button" disabled={saving} onClick={() => void changeDraft(true)}>Discard draft</button>
    {planError && <p role="alert">{planError}</p>}
  </section>;
  if (!plan && legacy) return <div className="budgets-page">{draftNotice}<section className="budget-panel">
    <h1>Review your saved browser plan</h1>
    <p>Your {money(legacy.budget)} plan starts {dateFormat.format(parseDate(legacy.start))}. Review its accounts and allocations, then save it to use it across devices.</p>
    <button type="button" className="budget-report-button" disabled={loading} onClick={() => openEditor('create', true)}>Review and import plan</button>
  </section></div>;

  const futurePlans = <section className="budget-panel budget-upcoming" aria-label="Scheduled budgets">
    <header><h3>Upcoming budgets</h3><button type="button" onClick={() => openEditor('schedule')}>Schedule a future budget</button></header>
    <p>{plan?.autoRepeat !== false ? 'A scheduled plan takes over at the start of a matching monthly cycle.' : 'Your current plan ends with this period unless you enable auto-repeat.'}</p>
    {snapshot.scheduledPlans.filter(item => item.id !== (cycle?.scheduled ? plan?.id : undefined)).map(item => <article key={item.id}>
      <strong>{getPlanCycle(item).label}</strong><p>{money(item.budget)} · {item.autoRepeat ? 'Repeats monthly' : 'One period'}</p>
      <button type="button" onClick={() => openEditor('edit', false, item)}>Edit scheduled plan</button>
      <button type="button" disabled={saving} onClick={() => setCancelPlan(item)}>Cancel scheduled plan</button>
    </article>)}
    {cancelPlan && <CancelScheduledBudget plan={cancelPlan} busy={saving} error={planError} onKeep={() => setCancelPlan(null)} onConfirm={async () => {
      setSaving(true); try { await savedBudget.cancelScheduled(cancelPlan, snapshot); setCancelPlan(null); setPlanError(''); }
      catch (cause) { setPlanError(requestError(cause, 'Unable to cancel your scheduled budget.')); } finally { setSaving(false); }
    }} />}
  </section>;
  const report = <>{futurePlans}<MonthlyBudgetReport userId={userId} environment={snapshot.environment} allowed={canDownloadReports} onViewPlans={onViewPlans} />
    {snapshot.hasHistory && <BudgetHistory userId={userId} environment={snapshot.environment} allowed={canDownloadReports} onViewPlans={onViewPlans} />}</>;
  const refreshBudget = <BudgetRefreshButton key={`${userId}:${snapshot.environment}`} accounts={accounts} accountIds={selectedIds}
    environment={snapshot.environment} loading={loading || spending.loading} loadError={!!(error || spending.error)}
    onRefresh={() => { reload(); spending.reload(); savedBudget.reload(); }} />;
  if (!plan) return <BudgetEmptyState actions={refreshBudget} completed={snapshot.hasHistory} onCreatePlan={() => openEditor('create')} loadError={error} onRetry={reload} loading={loading}>{draftNotice}{report}</BudgetEmptyState>;

  if (cycle?.scheduled) return <BudgetScheduledState actions={refreshBudget} plan={plan} onEdit={() => openEditor("edit")} onCancel={() => setCancelPlan(plan)}>{draftNotice}{report}</BudgetScheduledState>;

  return (
    <div className="budgets-page">
      <style>{styles}</style>

      <header className="budget-plan-heading">
        <div>
          <h1>Your monthly budget</h1>
          <p className="budget-plan-note">Today · {dateFormat.format(parseDate(today))}</p>
        </div>
        {plan && (
          <button type="button" className="budget-report-button" onClick={() => openEditor("edit")}>
            Edit plan
          </button>
        )}
      </header>

      {draftNotice}
      <section className="budget-panel budget-plan-summary">
        <div className="budget-summary-heading"><h3>Spending this cycle</h3>{refreshBudget}</div>
      {error || spending.error ? <BudgetLoadError error={error || spending.error} loading={loading || spending.loading} onRetry={() => { reload(); spending.reload(); }} />
        : loading || spending.loading ? <p className="budget-plan-note" role="status">Loading your budget spending…</p>
        : plan && cycle ? (
        <>
            <p className="budget-plan-note">{plan.autoRepeat !== false ? 'Auto-repeat is on · This plan continues each month until another scheduled plan starts.' : 'One period · Auto-repeat is off.'}</p>
            <p className="budget-plan-note">{cycle.label}{cycle.dayNumber !== null && <> · Day {cycle.dayNumber} of {cycle.cycleDays}</>}</p>
            {allocationError(plan.budget, plan.categories.map(category => category.allocation)) &&
              <p className="budget-plan-error" role="status">{allocationError(plan.budget, plan.categories.map(category => category.allocation))} Open Edit plan to finish your allocations.</p>}
            {hasUnavailableAccount && (
              <p className="budget-plan-error" role="status">
                An included account is unavailable. Open Edit plan to review your selection.
              </p>
            )}
            <strong className="budget-plan-amount">{money(spent)} spent</strong>
            <p className="budget-plan-note">of {money(plan.budget)} spending budget</p>
            <PercentBar spent={spent} limit={plan.budget} />
            <div className="budget-plan-balance" aria-live="polite">
              <p><strong>{money(Math.abs(plan.budget - spent))}</strong><span>{spent > plan.budget ? "over budget" : "remaining"}</span></p>
              {!cycle.scheduled && <span>{cycle.daysLeft} {cycle.daysLeft === 1 ? 'day' : 'days'} until the next cycle</span>}
            </div>
        </>
      ) : null}
      </section>

      {!error && !spending.error && !loading && !spending.loading && plan && cycle && <div className="budget-plan-columns">
            <div>{extraNames.length > 0 && <p className="budget-plan-note">Spending in {extraNames.join(', ')} is included in your total. Add {extraNames.length === 1 ? 'this category' : 'these categories'} in Edit plan to assign a limit.</p>}<BudgetSpendingCategories categories={displayCategories} entries={entries} accounts={accounts}
              orderControl={plan.categories.length > 1 && <BudgetCategoryOrder key={snapshot.revision} categories={plan.categories} onApply={async categories => {
                await savedBudget.save({ ...plan, categories }, snapshot, false, undefined, 'edit', { id: plan.id!, start: plan.start, end: plan.end });
              }} />} /></div>

            <div className="budget-plan-stack">
              <SpendingChart entries={entries} />

              {report}
            </div>
          </div>}
    </div>
  );
}
