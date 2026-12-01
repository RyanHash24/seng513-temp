import { usePlaidStatus } from './usePlaidStatus';
import { useState } from 'react';
import BankTransactions from './BankTransactions';
import LinkedAccounts from './LinkedAccounts';
import './Transactions.css';
import './PlaidTestPanel.css';

export default function PlaidTestPanel() {
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const { status } = usePlaidStatus();
  const sandbox = status?.environment === 'sandbox';
  return <div className="plaid-test-panel">
    {status && <section aria-label="Bank environment" className="plaid-workspace-switch">
      <h3>{sandbox ? 'Sandbox workspace' : 'Live bank workspace'}</h3>
      <p>{sandbox ? 'Connections use fictional bank data.' : 'Connections use real bank data.'}</p>
      {status.otherWorkspace ? <a href={status.otherWorkspace}>{sandbox ? 'Open live bank workspace' : 'Open Sandbox workspace'}</a>
        : <p>{sandbox ? 'A live workspace has not been configured.' : 'A Sandbox workspace has not been configured.'}</p>}
    </section>}
    <LinkedAccounts key={`accounts-${accountsVersion}`} onChanged={() => setHistoryVersion(value => value + 1)} />
    <BankTransactions key={`history-${historyVersion}`} onChanged={() => setAccountsVersion(value => value + 1)} />
  </div>;
}
