import { useId, useState } from 'react';
import './PlaidAccountChoice.css';

export type AccountOption = { id: string; name: string; mask: string | null; type: string };

export default function PlaidAccountPicker({ accounts, busy, message, failed, className, onConfirm, onCancel }: {
  accounts: AccountOption[]; busy: boolean; message: string; failed: boolean; className: string;
  onConfirm: (id: string) => void; onCancel: () => void;
}) {
  const name = useId();
  const [selected, setSelected] = useState('');
  return <section className="plaid-account-choice" aria-label="Choose one bank account" aria-busy={busy}>
    <h3>Choose your bank account</h3>
    <div className="plaid-account-limit" role="note" aria-label="Free plan account limit">
      <span className="plaid-account-limit-count" aria-hidden="true">1</span>
      <div><strong>Free plan: one bank account only</strong><p>Select the one account you want to add.</p></div>
    </div>
    <fieldset disabled={busy}><legend>Available accounts</legend>{accounts.map(account => <label key={account.id}>
      <input type="radio" name={name} value={account.id} checked={selected === account.id} onChange={() => setSelected(account.id)} />
      <span><strong>{account.name}{account.mask ? ` •${account.mask}` : ''}</strong><small>{account.type === 'credit' ? 'Credit card' : account.type === 'depository' ? 'Bank account' : account.type}</small></span>
    </label>)}</fieldset>
    {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
    <div className="plaid-account-actions"><button type="button" className={className} disabled={busy || !selected} onClick={() => onConfirm(selected)}>{busy ? 'Adding your account…' : 'Add selected account'}</button>
    <button type="button" className={className} disabled={busy} onClick={onCancel}>Cancel</button></div>
  </section>;
}
