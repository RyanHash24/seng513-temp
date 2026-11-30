import { activityAccountLabel } from './activityData';
import { getPlanCycle } from './budgetCycle';
import type { BudgetPlan } from './budgetState';
import { accountGroup, balanceTotals, currentBalance, formatAccountMoney } from './linkedAccountData';
import { linkedMonthlyTotals } from './overviewMetrics';
import { overviewGreeting } from './overviewData';
import type { LinkedAccount, PlaidStatus } from './plaid';
import { useActivityTransactions } from './useActivityTransactions';
import RetryButton from './RetryButton';
import activityIcon from './assets/navigation/activity.svg';
import budgetIcon from './assets/navigation/budget.svg';
import accountIcon from './assets/navigation/account-institution.svg';
import calendarIcon from './assets/overview/calendar.svg';
import './Dashboard.css';
import './AccountOverview.css';

type Props = {
  userId: string;
  firstName: string;
  accounts: LinkedAccount[];
  status: PlaidStatus | null;
  plan: BudgetPlan | null;
  hasBrowserPlan: boolean;
  hasHistory: boolean;
  today: string;
  onCreateBudget: () => void;
  onReviewBudget: () => void;
  onConnectAccount: () => void;
  onViewAccounts: () => void;
  onViewActivity: () => void;
};

const fullDate = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const monthDate = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const day = (value: string) => new Date(`${value}T00:00:00Z`);

export default function AccountOverview({ userId, firstName, accounts, status, plan, hasBrowserPlan, hasHistory, today,
  onCreateBudget, onReviewBudget, onConnectAccount, onViewAccounts, onViewActivity }: Props) {
  const activity = useActivityTransactions(userId, accounts.length ? status : null, {
    start: today.slice(0, 7) + '-01', end: today,
  });
  const cycle = plan ? getPlanCycle(plan, today) : null;
  const accountIds = new Set(accounts.map(account => account.id));
  const transactions = activity.transactions.filter(row => accountIds.has(row.accountId));
  const totals = linkedMonthlyTotals(accounts, transactions);
  const cash = balanceTotals(accounts.filter(account => accountGroup(account.accountType) === 'Cash'));
  const credit = balanceTotals(accounts.filter(account => account.accountType === 'credit_card'), true);
  const activityLoading = accounts.length > 0 && activity.loading;
  const moneyLines = (values: { currency: string; balance: number }[]) => values.length
    ? values.map(value => <span key={value.currency}>{formatAccountMoney(value.balance, value.currency)}</span>) : '—';
  const monthly = (key: 'spending' | 'income') => activity.error ? 'Unavailable' : activityLoading ? 'Loading…'
    : moneyLines(totals.map(([currency, amounts]) => ({ currency, balance: amounts[key] / 100 })));

  return <div className="fc-overview fc-account-overview">
    <header className="fc-overview-heading">
      <div><h1>{overviewGreeting(firstName)}</h1><p className="fc-overview-muted">Your connected accounts and recent activity in one place.</p></div>
      <span className="fc-overview-month"><img src={calendarIcon} alt="" />{monthDate.format(day(today))}</span>
    </header>

    <section className="fc-overview-card fc-overview-budget fc-account-overview-plan" aria-labelledby="account-overview-plan-title">
      <header className="fc-overview-card-heading">
        <div className="fc-overview-section-title"><span className="fc-overview-section-icon" aria-hidden="true"><img src={budgetIcon} alt="" /></span>
          <h2 id="account-overview-plan-title">{plan ? 'Your budget is scheduled' : hasBrowserPlan ? 'Review your saved budget' : hasHistory ? 'Ready for your next budget?' : 'No budget set yet'}</h2></div>
        {plan && <span className="fc-overview-status-pill">Upcoming budget</span>}
      </header>
      {plan && cycle ? <>
        <dl className="fc-overview-budget-stats">
          <div className="fc-overview-budget-stat"><dt>Plan starts</dt><dd><time dateTime={plan.start}>{fullDate.format(day(plan.start))}</time></dd></div>
          <div className="fc-overview-budget-stat"><dt>Until your plan starts</dt><dd>{cycle.daysUntilStart} {cycle.daysUntilStart === 1 ? 'day' : 'days'}</dd></div>
          <div className="fc-overview-budget-stat"><dt>Budgeted amount</dt><dd>{formatAccountMoney(plan.budget / 100, 'CAD')}</dd></div>
        </dl>
        <p className="fc-overview-card-note">{cycle.label} · {plan.autoRepeat === false ? 'One budget period' : 'Repeats monthly'}</p>
        <p className="fc-overview-card-note">Budget tracking begins on your start date. Your account activity is available below.</p>
        <button type="button" className="fc-overview-button" onClick={onReviewBudget}>Review scheduled budget</button>
      </> : <>
        <p className="fc-overview-card-note">{hasBrowserPlan ? 'Review the plan saved in this browser and save it to your account.' : 'Choose a spending limit and assign it to your categories. You can keep reviewing your accounts and activity as you plan.'}</p>
        <button type="button" className="fc-overview-button" onClick={hasBrowserPlan ? onReviewBudget : onCreateBudget}>{hasBrowserPlan ? 'Review saved budget' : 'Create your monthly plan'}</button>
      </>}
    </section>

    {accounts.length > 0 ? <>
      <div className="fc-account-overview-metrics" aria-label="Connected account summary">
        <section className="fc-overview-card"><h2>Cash balance</h2><p>{moneyLines(cash)}</p></section>
        <section className="fc-overview-card"><h2>Credit card balance owed</h2><p>{moneyLines(credit)}</p></section>
        <section className="fc-overview-card"><h2>Spent this month</h2><p>{monthly('spending')}</p></section>
        <section className="fc-overview-card"><h2>Income this month</h2><p>{monthly('income')}</p></section>
      </div>
      <p className="fc-account-overview-scope">Monthly totals run from {shortDate.format(day(today.slice(0, 7) + '-01'))} through {shortDate.format(day(today))}, using posted activity on connected cash and credit accounts. Refunds reduce spending. Transfers and credit card payments are excluded. Currencies are shown separately.</p>
      <div className="fc-overview-grid">
        <section className="fc-overview-card" aria-labelledby="account-overview-activity-title">
          <header className="fc-overview-card-heading"><div><h2 id="account-overview-activity-title">Recent activity</h2><p className="fc-overview-card-note">Your latest transactions this month across linked accounts.</p></div>
            <button type="button" className="fc-overview-link" onClick={onViewActivity}>View all activity <span aria-hidden="true">→</span></button></header>
          {activity.error ? <div className="fc-account-overview-error" role="alert"><p>{activity.error}</p><RetryButton onClick={activity.reload} loading={activityLoading} loadingLabel="Loading activity…" className="fc-overview-outline-button">Try again</RetryButton></div>
            : activityLoading ? <p className="fc-overview-empty" role="status">Loading your recent activity…</p>
            : transactions.length ? <ul className="fc-overview-activity">{transactions.slice(0, 5).map(row => <li key={row.id}>
              <span className="fc-overview-merchant-icon" aria-hidden="true"><img src={activityIcon} alt="" /></span>
              <div className="fc-overview-merchant"><strong>{row.merchantName || row.description}</strong><p>{row.category} · {activityAccountLabel(row, accounts)}{row.status === 'pending' ? ' · Pending' : ''}</p></div>
              <time dateTime={row.date}>{shortDate.format(day(row.date))}</time>
              <span className={`fc-overview-transaction-amount${['income', 'refund'].includes(row.kind) ? ' fc-overview-positive' : ''}`}>{new Intl.NumberFormat('en-CA', { style: 'currency', currency: row.currency, currencyDisplay: 'code', signDisplay: 'exceptZero' }).format(Number(row.amount))}</span>
            </li>)}</ul> : <p className="fc-overview-empty">No imported transactions this month. Open Activity to sync accounts or choose another date range.</p>}
        </section>
        <section className="fc-overview-card" aria-labelledby="account-overview-accounts-title">
          <header className="fc-overview-card-heading"><h2 id="account-overview-accounts-title">Connected accounts</h2><button type="button" className="fc-overview-link" onClick={onViewAccounts}>View accounts <span aria-hidden="true">→</span></button></header>
          <ul className="fc-account-overview-accounts">{accounts.map(account => {
            const balance = currentBalance(account);
            const isCredit = account.accountType === 'credit_card';
            const balanceLabel = isCredit ? balance != null && balance < 0 ? 'Credit balance' : 'Amount owed' : account.accountType === 'loan' ? 'Amount owed' : 'Current balance';
            return <li key={account.id}>
              <span className="fc-overview-section-icon" aria-hidden="true"><span className="fc-account-overview-bank-icon" style={{ maskImage: `url(${accountIcon})` }} /></span>
              <div><strong>{account.name}{account.mask && ` · •${account.mask}`}</strong><p>{account.institution} · {accountGroup(account.accountType)}</p>
                <span>{balanceLabel}</span><b>{formatAccountMoney(isCredit && balance != null ? Math.abs(balance) : balance, account.currency)}</b>
                {account.connectionStatus !== 'connected' && <p className="fc-overview-account-notice">Reconnect to update this account.</p>}
              </div>
            </li>;
          })}</ul>
        </section>
      </div>
    </> : <section className="fc-overview-card"><h2>Connect your first account</h2><p className="fc-overview-card-note">Bring in account balances and transactions with Plaid. You can also create a budget before connecting.</p><button type="button" className="fc-overview-outline-button" onClick={onConnectAccount}>Connect an account</button></section>}
  </div>;
}
