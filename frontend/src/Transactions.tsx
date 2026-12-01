import RetryButton from './RetryButton';
import { useState } from 'react';
import activityIcon from './assets/navigation/activity.svg';
import groceriesIcon from './assets/overview/groceries.svg';
import transportIcon from './assets/overview/transport.svg';
import ActivityFilters from './ActivityFilters';
import type { ActivityTransaction, ActivityFilters as Filters } from './activityData';
import { useSavedAccounts } from './useSavedAccounts';
import { useActivityTransactions } from './useActivityTransactions';
import {
  activityAccountLabel,
  activityAmount,
  activityDate,
  calendarMonth,
  currentMonth,
  filterActivity,
} from './activityData';
import './Activity.css';
import SyncBankButton from './SyncBankButton';

function ImportedActivity({
  userId,
  onViewAccounts,
}: {
  userId: string;
  onViewAccounts: () => void;
}) {
  const saved = useSavedAccounts();
  const [filters, setFilters] = useState<Filters>(() => ({
    ...calendarMonth(currentMonth()),
    accounts: [],
    categories: [],
    search: '',
    mode: '',
  }));
  const period = { start: filters.start, end: filters.end };
  const feed = useActivityTransactions(userId, saved.status, period);
  const transactions = filterActivity(feed.transactions, saved.accounts, filters);
  const loading = saved.loading || (!!saved.status?.configured && feed.loading);
  const error = saved.error || feed.error;
  const categoryOptions = [
    ...new Set([
      ...feed.transactions.map((transaction) => transaction.category),
      ...filters.categories,
    ]),
  ].sort();
  const accountOptions = new Map(
    saved.accounts.map((account) => [
      account.id,
      {
        id: account.id,
        name: account.name + (account.mask ? ' •' + account.mask : ''),
        description: account.institution,
      },
    ]),
  );
  for (const transaction of feed.transactions) {
    if (!accountOptions.has(transaction.accountId))
      accountOptions.set(transaction.accountId, {
        id: transaction.accountId,
        name: transaction.accountName,
        description: transaction.institution,
      });
  }
  function clearFilters() {
    setFilters({ ...calendarMonth(currentMonth()), accounts: [], categories: [], search: '', mode: '' });
  }
  function transactionIcon(transaction: ActivityTransaction) {
    if (/food|grocer|dining/i.test(transaction.category)) return groceriesIcon;
    if (/transport|travel/i.test(transaction.category)) return transportIcon;
    return activityIcon;
  }
  const byDate = new Map<string, typeof transactions>();
  for (const transaction of transactions) {
    const group = byDate.get(transaction.date) || [];
    group.push(transaction);
    byDate.set(transaction.date, group);
  }
  function reload() {
    saved.reload();
    feed.reload();
  }
  const syncConnections = [
    ...new Map(
      saved.accounts
        .filter((account) => account.accountType !== 'investment')
        .map((account) => [account.connectionId, account.institution]),
    ).entries(),
  ];
  return (
    <div className="fc-activity">
      <header className="fcat-heading">
        <div>
          <h1>Your activity</h1>
          <p>Imported transactions from your connected accounts.</p>
        </div>
      </header>
      {saved.status?.configured && syncConnections.length > 0 && (
        <details className="fcat-sync-accounts">
          <summary>Sync accounts</summary>
          <p>Import available bank transactions using your existing connections.</p>
          {syncConnections.map(([id, institution]) => (
            <div className="fcat-sync-bank" key={id}>
              <strong>{institution}</strong>
              <SyncBankButton
                connectionId={id}
                environment={saved.status!.environment}
                onSynced={reload}
              />
            </div>
          ))}
        </details>
      )}
      <ActivityFilters
        accounts={[...accountOptions.values()]}
        categories={categoryOptions}
        filters={filters}
        onChange={setFilters}
        onClear={clearFilters}
        count={transactions.length}
        loading={loading && !error}
        error={!!error}
      />
      <div className="fcat-layout">
        <section
          className="fcat-card"
          aria-labelledby="activity-list-title"
          aria-busy={loading}
        >
          <header className="fcat-card-header">
            <h2 id="activity-list-title">Transactions</h2>
            <div className="fcat-refresh">
              {feed.loadedAt && !loading && !error && (
                <span>
                  Loaded{' '}
                  {new Date(feed.loadedAt).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              )}
              <RetryButton onClick={reload} loading={loading} loadingLabel="Refreshing…">
                Refresh
              </RetryButton>
            </div>
          </header>
          <div className="fcat-scroll" tabIndex={0} role="region" aria-label="Transaction list">
            {error ? (
              <div className="fcat-message fcat-error" role="alert">
                <h3>Unable to load activity</h3>
                <p>{error}</p>
                <RetryButton onClick={reload} loading={loading} loadingLabel="Loading activity…">Retry</RetryButton>
              </div>
            ) : loading ? (
              <p className="fcat-message" role="status">
                Loading your imported transactions…
              </p>
            ) : !feed.transactions.length ? (
              <div className="fcat-message">
                <h3>No transactions in this period</h3>
                <p>
                  {saved.accounts.length
                    ? 'Use Sync accounts above to import available bank history for this period.'
                    : 'Connect an account to import your bank history.'}
                </p>
                <button onClick={onViewAccounts}>
                  {saved.accounts.length ? 'View accounts' : 'Connect an account'}
                </button>
              </div>
            ) : !transactions.length ? (
              <div className="fcat-message">
                <h3>No matching transactions</h3>
                <p>Try another search or clear your filters.</p>
                <button onClick={clearFilters}>Clear filters</button>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Merchant</th>
                    <th>Category</th>
                    <th>Account</th>
                    <th className="fcat-amount">Amount</th>
                  </tr>
                </thead>
                {[...byDate].map(([date, group]) => (
                  <tbody key={date}>
                    <tr className="fcat-date-row">
                      <th colSpan={4}>
                        <time dateTime={date}>{activityDate(date)}</time>
                      </th>
                    </tr>
                    {group.map((transaction) => (
                      <tr
                        key={transaction.id}
                        className="fcat-row"
                      >
                        <td>
                          <div className="fcat-merchant">
                            <span className="fcat-transaction-icon">
                              <img src={transactionIcon(transaction)} alt="" />
                            </span>
                            <span>{transaction.merchantName || transaction.description}</span>
                          </div>
                        </td>
                        <td className="fcat-category-cell">{transaction.category}</td>
                        <td className="fcat-account-cell">
                          {activityAccountLabel(transaction, saved.accounts)}
                        </td>
                        <td
                          className={
                            'fcat-amount' + (Number(transaction.amount) > 0 ? ' fcat-positive' : '')
                          }
                        >
                          {activityAmount(transaction)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            )}
          </div>
          {!loading && !error && (
            <footer className="fcat-table-footer">
              <span>
                {transactions.length} {transactions.length === 1 ? 'transaction' : 'transactions'}
              </span>
              <span>
                {activityDate(period.start)} – {activityDate(period.end)}
              </span>
            </footer>
          )}
        </section>

      </div>
    </div>
  );
}

export default function Transactions({
  userId,
  onViewAccounts,
}: {
  userId: string;
  hasLinkedAccounts: boolean;
  onViewAccounts: () => void;
}) {
  return <ImportedActivity key={userId} userId={userId} onViewAccounts={onViewAccounts} />;
}
