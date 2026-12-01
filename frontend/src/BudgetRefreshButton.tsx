import { useEffect, useRef, useState } from 'react';
import RetryButton from './RetryButton';
import { plaidRequest, type LinkedAccount, type PlaidEnvironment } from './plaid';
import { budgetSyncMessage, syncBudgetAccounts, type BankSyncResult } from './budgetSync';
import { requestError } from './requestError';

export default function BudgetRefreshButton({ accounts, accountIds, environment, loading, loadError, onRefresh }: {
  accounts: LinkedAccount[]; accountIds: string[]; environment: PlaidEnvironment;
  loading: boolean; loadError: boolean; onRefresh: () => void;
}) {
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<{ message: string; failed: boolean } | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function refresh() {
    if (request.current || loading) return;
    const controller = new AbortController();
    request.current = controller;
    setSyncing(true);
    setNotice(null);
    let notice: { message: string; failed: boolean };
    try {
      const result = await syncBudgetAccounts(accounts, accountIds, connectionId =>
        plaidRequest<BankSyncResult>('sync', environment, { body: { connectionId }, signal: controller.signal }), controller.signal);
      notice = { message: budgetSyncMessage(result), failed: result.failures.length > 0 };
    } catch (cause) {
      notice = { message: requestError(cause, 'Unable to sync your budget accounts.'), failed: true };
    }
    if (controller.signal.aborted) return;
    // Reload even after a partial sync so successful bank updates become visible.
    onRefresh();
    setNotice(notice);
    setSyncing(false);
    request.current = null;
  }

  return <div className="budget-refresh-control">
    <RetryButton onClick={() => void refresh()} loading={syncing || loading} loadingLabel={syncing ? 'Syncing accounts…' : 'Refreshing budget…'}>Refresh budget</RetryButton>
    {notice && !syncing && !loading && <p className={notice.failed || loadError ? 'budget-refresh-error' : 'budget-refresh-status'}
      role={notice.failed || loadError ? 'alert' : 'status'}>{notice.message} {loadError
        ? 'Budget totals could not be refreshed. Check your connection and try again.'
        : 'Budget totals refreshed from saved posted transactions.'}</p>}
  </div>;
}
