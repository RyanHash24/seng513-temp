import type { AuthUser } from './auth';
import { activityAccountLabel } from './activityData';
import { currentDay, type BudgetPlan } from './budgetState';
import AccountOverview from './AccountOverview';
import Dashboard from './Dashboard';
import { overviewBudgetContext, overviewBudgetSummary } from './overviewMetrics';
import { useActivityTransactions } from './useActivityTransactions';
import type { SavedBudget } from './useBudgetPlan';
import { getPlanCycle } from './budgetCycle';
import { useBudgetSpending } from './useBudgetSpending';
import type { useSavedAccounts } from './useSavedAccounts';
import WorkspaceEmptyState, { EmptyStateCard } from './WorkspaceEmptyState';

type Props = {
  user: AuthUser;
  savedBudget: SavedBudget;
  accounts: ReturnType<typeof useSavedAccounts>;
  onCreateBudget: () => void;
  onReviewBudget: () => void;
  onConnectAccount: () => void;
  onViewAccounts: () => void;
  onViewActivity: () => void;
  onViewPlans: () => void;
};

export default function WorkspaceOverview(props: Props) {
  const { savedBudget, accounts } = props;
  if (savedBudget.error || accounts.error) return <WorkspaceEmptyState label="Overview">
    {savedBudget.error && <div role="alert"><EmptyStateCard title="Unable to refresh your budget" action="Try again" actionLoading={savedBudget.refreshing} onAction={savedBudget.reload}>
      <p>{savedBudget.error}</p></EmptyStateCard></div>}
    {accounts.error && <div role="alert"><EmptyStateCard title="Unable to load your accounts" action="Try again" actionLoading={accounts.loading} onAction={accounts.reload}>
      <p>{accounts.error}</p></EmptyStateCard></div>}
  </WorkspaceEmptyState>;
  if (!savedBudget.snapshot || accounts.loading) return <WorkspaceEmptyState label="Overview">
    <p role="status">Loading your overview…</p>
  </WorkspaceEmptyState>;
  if (savedBudget.snapshot.environment !== accounts.status?.environment) return <WorkspaceEmptyState label="Overview">
    <EmptyStateCard title="Bank environment changed" action="Refresh overview" actionLoading={accounts.loading || savedBudget.refreshing} onAction={() => { accounts.reload(); savedBudget.reload(); }}>
      <p>Refresh to load accounts and budget figures from the same environment.</p>
    </EmptyStateCard>
  </WorkspaceEmptyState>;
  const plan = savedBudget.snapshot.plan;
  const today = currentDay();
  const { cycle } = overviewBudgetContext(plan, accounts.accounts, today);
  if (plan && !cycle?.scheduled) return <OverviewFigures {...props} plan={plan} today={today} />;
  return <AccountOverview userId={props.user.id} firstName={props.user.firstName} accounts={accounts.accounts} status={accounts.status}
    plan={plan} hasBrowserPlan={!!savedBudget.legacy} hasHistory={savedBudget.snapshot.hasHistory} today={today}
    onCreateBudget={props.onCreateBudget} onReviewBudget={props.onReviewBudget} onConnectAccount={props.onConnectAccount}
    onViewAccounts={props.onViewAccounts} onViewActivity={props.onViewActivity} />;
}

function OverviewFigures({ user, plan, accounts, today, onViewActivity, onReviewBudget, onViewPlans }: Props & { today: string; plan: BudgetPlan }) {
  const linked = accounts.accounts;
  const { availableIds, hasUnavailableAccount } = overviewBudgetContext(plan, linked, today);
  const cycle = getPlanCycle(plan, today);
  const start = cycle.firstDay.toISOString().slice(0, 10);
  const spending = useBudgetSpending(accounts.status?.environment, availableIds, start, today);
  const activity = useActivityTransactions(user.id, linked.length ? accounts.status : null, { start, end: today });
  if (spending.error || activity.error) return <div role="alert"><EmptyStateCard title="Unable to load activity" action="Try again" actionLoading={spending.loading || activity.loading} onAction={() => { spending.reload(); activity.reload(); }}>
    <p>{spending.error || activity.error}</p></EmptyStateCard></div>;
  if (spending.loading || (linked.length > 0 && activity.loading)) return <p role="status">Loading account activity…</p>;

  const linkedIds = new Set(linked.map(account => account.id));
  const posted = activity.transactions.filter(row => row.status === 'posted' && linkedIds.has(row.accountId));
  const summary = overviewBudgetSummary(plan, linked, spending.entries, today);
  return <Dashboard onViewActivity={onViewActivity} onReviewBudget={onReviewBudget} onViewPlans={onViewPlans}
    unavailableAccounts={hasUnavailableAccount} data={{
      viewer: user, asOf: new Date().toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      updatedAt: activity.loadedAt || null, linkedAccountCount: linked.length,
      period: { start, end: new Date(cycle.nextStart.getTime() - 86400000).toISOString().slice(0, 10),
        allocated: plan.budget / 100, spent: summary.spent / 100 },
      spending: summary.categories.map(({ name, amount }) => ({ category: name, amount: amount / 100,
        allocated: (plan.categories.find(category => category.name.trim().toLowerCase() === name.trim().toLowerCase())?.allocation ?? 0) / 100 })),
      recentTransactions: posted.slice(0, 5).map(row => ({ id: row.id, date: row.date, merchant: row.merchantName || row.description,
        category: row.category, account: activityAccountLabel(row, linked), amount: Number(row.amount), currency: row.currency })),
    }} />;
}
