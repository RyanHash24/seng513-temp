import type { LinkedAccount } from './plaid';
import { requestError } from './requestError.ts';

export type BankSyncResult = { added: number; modified: number; removed: number; skipped: number; updateStatus: string };
export type BudgetSyncResult = { banks: number; added: number; modified: number; removed: number; skipped: number; waiting: boolean; failures: string[] };

export async function syncBudgetAccounts(accounts: LinkedAccount[], accountIds: string[], sync: (connectionId: string) => Promise<BankSyncResult>, signal?: AbortSignal): Promise<BudgetSyncResult> {
  const selected = new Set(accountIds);
  const relevant = accounts.filter(account => selected.has(account.id) && account.currency === 'CAD' &&
    ['cash', 'chequing', 'savings', 'credit_card'].includes(account.accountType));
  const connections = new Map(relevant.map(account => [account.connectionId, account]));
  const result: BudgetSyncResult = { banks: 0, added: 0, modified: 0, removed: 0, skipped: 0, waiting: false, failures: [] };
  if (accountIds.some(id => !relevant.some(account => account.id === id)))
    result.failures.push('Some selected accounts are unavailable. Review your accounts in Edit plan.');
  for (const [connectionId, account] of connections) {
    if (signal?.aborted) throw new DOMException('Refresh cancelled', 'AbortError');
    if (account.connectionStatus !== 'connected') {
      result.failures.push(`${account.institution} needs reconnection. Open Settings → Connected Accounts.`);
      continue;
    }
    try {
      const update = await sync(connectionId);
      if (![update.added, update.modified, update.removed, update.skipped].every(value => Number.isSafeInteger(value) && value >= 0))
        throw new Error('The bank returned an invalid sync result. Please try again.');
      result.banks++;
      result.added += update.added;
      result.modified += update.modified;
      result.removed += update.removed;
      result.skipped += update.skipped;
      result.waiting ||= ['NOT_READY', 'INITIAL_UPDATE_COMPLETE'].includes(update.updateStatus);
    } catch (cause) {
      if (signal?.aborted) throw cause;
      result.failures.push(requestError(cause, `Unable to sync ${account.institution}.`));
    }
  }
  return result;
}

export function budgetSyncMessage(result: BudgetSyncResult) {
  const summary = result.banks ? `Synced ${result.banks} ${result.banks === 1 ? 'bank' : 'banks'}. ${result.added} added, ${result.modified} updated, ${result.removed} removed.`
    : result.failures.length ? 'Bank sync did not complete.' : 'No banks needed syncing.';
  return [summary, result.waiting ? 'Some bank history is still loading. Refresh again shortly.' : '',
    result.skipped ? 'Some bank updates were for accounts not saved in FinClear.' : '', ...result.failures].filter(Boolean).join(' ');
}
