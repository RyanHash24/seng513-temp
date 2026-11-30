import RetryButton from './RetryButton';
import { requestError } from './requestError';
import { useEffect, useState } from 'react';
import { usePlaidLink } from 'react-plaid-link';
import { plaidRequest, type PlaidEnvironment, type PlaidStatus } from './plaid';
import { usePlaidStatus } from './usePlaidStatus';
import PlaidAccountPicker, { type AccountOption } from './PlaidAccountPicker';

type BankImport = { connectionId: string; environment: PlaidEnvironment };
type Completion = { importBankHistory: boolean; sessionId: string; publicToken?: string; accountIds?: string[]; environment: PlaidEnvironment };

export default function PlaidConnectButton({ onConnected, className = 'settings-save', connectionId, status: suppliedStatus, product }: {
  onConnected?: () => void; className?: string; connectionId?: string; status?: PlaidStatus; product?: 'investments';
}) {
  const { status, error: configurationError } = usePlaidStatus(suppliedStatus);
  const [session, setSession] = useState<{ token: string; id: string; environment: PlaidEnvironment; maxBankAccounts?: number | null } | null>(null);
  const [pending, setPending] = useState<Completion | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [bankImport, setBankImport] = useState<BankImport | null>(null);
  const [accountChoice, setAccountChoice] = useState<{ completion: Completion; accounts: AccountOption[] } | null>(null);

  async function importTransactions(bank: BankImport) {
    setBusy(true); setFailed(false);
    setBankImport(bank);
    setMessage('Bank connected. Importing transactions…');
    try {
      const result = await plaidRequest<{ added: number; updateStatus: string }>('sync', bank.environment,
        { body: { connectionId: bank.connectionId } });
      if (!result.added && ['NOT_READY', 'INITIAL_UPDATE_COMPLETE', 'TRANSACTIONS_UPDATE_STATUS_UNKNOWN'].includes(result.updateStatus)) {
        setMessage('Your accounts are connected. Plaid is preparing transaction history. Retry shortly or continue and sync from Activity.');
        return;
      }
      setBankImport(null);
      setMessage('Bank connected. Available transactions imported.');
      onConnected?.();
    } catch (cause) {
      setFailed(true);
      setMessage(requestError(cause, 'Your accounts are connected, but bank transactions could not be imported.'));
    } finally {
      setBusy(false);
    }
  }
  async function finish(completion: Completion) {
    setBusy(true); setFailed(false); setMessage(connectionId ? 'Confirming account access…' : 'Saving linked accounts…');
    try {
      const { importBankHistory, ...request } = completion;
      const saved = await plaidRequest<{ connectionId: string }>(connectionId ? 'update' : 'exchange', completion.environment, { body: request });
      setAccountChoice(null);
      setPending(null);
      setSession(null);
      if (importBankHistory) {
        await importTransactions({ connectionId: saved.connectionId, environment: completion.environment });
        return;
      }
      setMessage(connectionId ? product === 'investments' ? 'Investment activity authorized. You can sync it now.' : 'Bank reconnected successfully.' : 'Bank connected successfully.');
      onConnected?.();
    } catch (cause) {
      if (cause instanceof Error && 'connectionId' in cause && cause.connectionId) setPending(null);
      setFailed(true);
      setMessage(requestError(cause, 'Unable to confirm your bank connection was saved.'));
    }
    finally { setSession(null); setBusy(false); }
  }
  const { open, ready, error } = usePlaidLink({
    token: session?.token || null,
    onSuccess: async (publicToken, metadata) => {
      if (!session) return;
      const completion: Completion = { sessionId: session.id, environment: session.environment,
        importBankHistory: !connectionId && !product && metadata.accounts.some(account => account.type !== 'investment'),
        ...(connectionId ? {} : { publicToken }),
        ...(metadata.accounts.length ? { accountIds: metadata.accounts.map(account => account.id) } : {}) };
      setPending(completion);
      if (session.maxBankAccounts === 1 && metadata.accounts.length > 1) {
        setAccountChoice({ completion, accounts: metadata.accounts.map(account => ({ id: account.id,
          name: account.name || 'Bank account', mask: account.mask, type: account.type || 'bank' })) });
        setSession(null); setBusy(false); setFailed(false); setMessage('');
        return;
      }
      await finish(completion);
    },
    onExit: cause => {
      setSession(null); setBusy(false); setFailed(!!cause);
      setMessage(cause ? 'Bank linking could not be completed. Please try again.' : 'Bank linking cancelled.');
    },
  });
  useEffect(() => { if (session && ready) open(); }, [session, ready, open]);
  async function start() {
    if (!status?.configured) return;
    setBusy(true); setFailed(false); setMessage(''); setSession(null); setPending(null); setAccountChoice(null);
    try {
      const data = await plaidRequest<{ linkToken: string; sessionId: string; maxBankAccounts?: number | null }>('link-token', status.environment,
        { body: { ...(connectionId ? { connectionId } : {}), ...(product ? { product } : {}) } });
      setSession({ token: data.linkToken, id: data.sessionId, environment: status.environment,
        maxBankAccounts: data.maxBankAccounts === undefined ? status.maxBankAccounts : data.maxBankAccounts });
    }
    catch (cause) { setFailed(true); setMessage(requestError(cause, connectionId ? 'Unable to reconnect your bank.' : 'Unable to start bank linking.')); setBusy(false); }
  }
  if (accountChoice) return <PlaidAccountPicker key={accountChoice.completion.sessionId} accounts={accountChoice.accounts}
    busy={busy} message={message} failed={failed} className={className} onConfirm={selectedAccount => {
      const completion = { ...accountChoice.completion, accountIds: [selectedAccount],
        importBankHistory: !connectionId && !product && accountChoice.accounts.find(account => account.id === selectedAccount)?.type !== 'investment' };
      setPending(completion); void finish(completion);
    }} onCancel={() => { setAccountChoice(null); setPending(null); setFailed(false); setMessage('Account selection cancelled. No accounts were added.'); }} />;
  if (bankImport) return <div>
    <p role={failed ? 'alert' : 'status'}>{message}</p>
    <RetryButton className={className} loading={busy} loadingLabel="Importing transactions…" onClick={() => void importTransactions(bankImport)}>Retry import</RetryButton>
    {!busy && <button type="button" className={className} onClick={() => { setBankImport(null); onConnected?.(); }}>Continue</button>}
  </div>;
  return <div>
    {!suppliedStatus && status?.environment === 'production' && <p>Live bank connections</p>}
    <button className={className} type="button" onClick={() => void start()} disabled={!status?.configured || (busy && !error)}>
      {busy && !error ? 'Connecting…' : connectionId ? product === 'investments' ? 'Enable investment activity' : 'Reconnect' : product === 'investments' ? 'Connect an investment account' : status?.environment === 'production' ? 'Connect a real bank' : 'Connect with Plaid'}
    </button>
    {pending && <RetryButton className={className} loading={busy} loadingLabel="Saving accounts…" onClick={() => void finish(pending)}>Retry saving</RetryButton>}
    {error ? <p role="alert">Unable to load Plaid. Check your connection and try again.</p> : message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
    {configurationError && <p role="alert">{configurationError}</p>}
    {status && !status.configured && <p role="status">Bank connections are not enabled for this environment.</p>}
  </div>;
}
