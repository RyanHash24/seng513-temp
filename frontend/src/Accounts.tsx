import { useState } from "react";
import accountsIcon from "./assets/navigation/accounts.svg";

const filters = [
  "All accounts",
  "Cash",
  "Credit cards",
  "Investments",
  "Loans",
] as const;

type Filter = (typeof filters)[number];
type AccountType = Exclude<Filter, "All accounts">;

type Account = {
  id: string;
  name: string;
  provider: string;
  lastFour: string;
  type: AccountType;
  status: "Connected" | "Reconnect" | "Sample data";
  balance: number | null;
};

const accounts: Account[] = [
  {
    id: "chequing",
    name: "Everyday chequing",
    provider: "Bank A",
    lastFour: "4821",
    type: "Cash",
    status: "Connected",
    balance: 2480,
  },
  {
    id: "operating",
    name: "Operating account",
    provider: "Bank B",
    lastFour: "2607",
    type: "Cash",
    status: "Connected",
    balance: 12500,
  },
  {
    id: "savings",
    name: "Business savings",
    provider: "",
    lastFour: "7302",
    type: "Cash",
    status: "Reconnect",
    balance: null,
  },
  {
    id: "rewards",
    name: "Rewards credit card",
    provider: "Bank A",
    lastFour: "9164",
    type: "Credit cards",
    status: "Connected",
    balance: 420,
  },
  {
    id: "cashback",
    name: "Cashback credit card",
    provider: "Bank C",
    lastFour: "1048",
    type: "Credit cards",
    status: "Sample data",
    balance: 1240,
  },
  {
    id: "brokerage",
    name: "Sample brokerage",
    provider: "",
    lastFour: "",
    type: "Investments",
    status: "Sample data",
    balance: 18300,
  },
];

const currency = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});

const connectedCash = accounts.filter(
  (account) => account.type === "Cash" && account.status === "Connected",
);

const cashTotal = connectedCash.reduce(
  (sum, account) => sum + (account.balance ?? 0),
  0,
);

const cardTotal = accounts
  .filter((account) => account.type === "Credit cards" && account.status === "Connected")
  .reduce((sum, account) => sum + (account.balance ?? 0), 0);

const needsAttention = accounts.filter((account) => account.status === "Reconnect");

function accountDescription(account: Account) {
  return [
    account.provider,
    account.lastFour && `•${account.lastFour}`,
    account.balance === null && "Balance unavailable",
  ].filter(Boolean).join(" · ");
}

function balanceLabel(account: Account) {
  if (account.balance === null) return "Balance unavailable";
  return account.type === "Credit cards" ? "Amount owed" : "Balance";
}

function formatBalance(balance: number | null) {
  return balance === null ? "—" : currency.format(balance);
}

function AccountStatus({ status }: { status: Account["status"] }) {
  return status === "Reconnect" ? (
    <small className="fca-status-warning">Reconnection needed</small>
  ) : (
    <small className="fca-status">{status}</small>
  );
}

const styles = `
  .fc-accounts {
    --fca-surface: var(--fc-surface, #12221c);
    --fca-border: var(--fc-border, #263c31);
    --fca-muted: var(--fc-muted, #9bb0a3);
    --fca-accent: var(--fc-accent, #61d98f);
    --fca-selected: var(--fc-selected, #163d2a);
    --fca-subtle: var(--fc-subtle, #172a22);
    --fca-warning: var(--fc-warning, #ffbc68);
    --fca-cash-secondary: #36b64b;

    padding: 40px;
    background: var(--fc-background, #0b1512);
    color: var(--fc-text, #eafaf0);
    color-scheme: var(--fc-color-scheme, dark);
  }

  .fc-shell[data-theme="light"] .fc-accounts {
    --fca-cash-secondary: #528c6a;
  }

  .fc-shell[data-theme="light"] .fca-icon img {
    filter: brightness(0.52);
  }

  .fc-accounts * { box-sizing: border-box; }
  .fc-accounts :is(h1, h2, h3, p) { margin: 0; }
  .fc-accounts h1 { font-size: 30px; font-weight: 600; line-height: 1.25; }
  .fc-accounts h2 { font-size: 17px; font-weight: 500; }
  .fca-muted { color: var(--fca-muted); font-size: 13px; line-height: 1.5; }
  .fca-heading { margin-bottom: 28px; }
  .fca-heading p { margin-top: 8px; }
  .fca-summary, .fca-layout { display: grid; gap: 20px; }
  .fca-summary { grid-template-columns: repeat(3, minmax(0, 1fr)); }

  .fca-layout {
    grid-template-columns: minmax(0, 7fr) minmax(205px, 3fr);
    align-items: start;
    margin-top: 28px;
  }

  .fca-card {
    min-width: 0;
    padding: 24px;
    border: 1px solid var(--fca-border);
    border-radius: 12px;
    background: var(--fca-surface);
  }

  .fca-highlight { background: var(--fca-selected); }

  .fca-value {
    display: block;
    margin: 8px 0;
    font-size: 30px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .fca-highlight .fca-value, .fca-status { color: var(--fca-accent); }
  .fca-status-warning { color: var(--fca-warning); }
  .fca-list { padding: 0; overflow: hidden; }

  .fca-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 12px 16px;
  }

  .fc-accounts button {
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .fc-accounts button:focus-visible {
    outline: 2px solid var(--fca-accent);
    outline-offset: -2px;
  }

  .fca-filter, .fca-back {
    min-height: 40px;
    padding: 8px 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
  }

  .fc-accounts .fca-filter { color: var(--fca-muted); font-size: 13px; }

  .fc-accounts .fca-filter[aria-pressed="true"] {
    background: var(--fca-selected);
    color: var(--fca-accent);
    font-weight: 600;
  }

  .fca-group h2 {
    padding: 8px 16px;
    background: var(--fca-subtle);
    color: var(--fca-muted);
    font-size: 11px;
    text-transform: uppercase;
  }

  .fc-accounts .fca-row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 56px;
    padding: 10px 16px;
    border: 0;
    border-bottom: 1px solid var(--fca-border);
    background: transparent;
    text-align: left;
    font-size: 14px;
  }

  .fc-accounts .fca-row:hover { background: var(--fca-selected); }
  .fca-row span { min-width: 0; }
  .fca-row small { display: block; margin-top: 4px; font-size: 11px; }
  .fca-row-name { overflow-wrap: anywhere; }
  .fca-row-amount { min-width: 85px; text-align: right; white-space: nowrap; }

  .fca-icon {
    display: grid;
    width: 40px;
    height: 40px;
    place-items: center;
    border-radius: 8px;
    background: var(--fca-subtle);
  }

  .fca-empty { padding: 24px; }

  .fca-track {
    display: flex;
    gap: 4px;
    height: 12px;
    margin: 16px 0;
    overflow: hidden;
    border-radius: 4px;
    background: var(--fca-border);
  }

  .fca-track span { background: var(--fca-accent); }
  .fca-track span:nth-child(even) { background: var(--fca-cash-secondary); }
  .fca-cash-list { margin: 0; }
  .fca-cash-list div { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; }
  .fca-cash-list dd { margin: 0; white-space: nowrap; }
  .fc-accounts p.fca-note { margin-top: 16px; }

  .fca-attention {
    margin-top: 20px;
    border-color: var(--fca-warning);
    background: var(--fc-warning-surface, #2a2418);
    color: var(--fca-warning);
  }

  .fc-accounts .fca-back { margin-bottom: 12px; color: var(--fca-accent); }
  .fca-detail-summary { max-width: 640px; }
  .fca-detail-activity { max-width: 640px; margin-top: 20px; }

  @media (max-width: 950px) {
    .fca-layout { grid-template-columns: minmax(0, 1fr); }
  }

  @media (max-width: 700px) {
    .fc-accounts { padding: 24px 20px; }
    .fca-summary { grid-template-columns: minmax(0, 1fr); gap: 12px; }
    .fca-card { padding: 16px; }
    .fca-list { padding: 0; }

    .fc-accounts .fca-row {
      gap: 8px;
      padding-inline: 12px;
    }

    .fca-row-amount { min-width: 0; }
  }
`;

export default function Accounts() {
  const [filter, setFilter] = useState<Filter>("All accounts");
  const [selected, setSelected] = useState<Account | null>(null);

  const groups = filters
    .filter((type): type is AccountType => type !== "All accounts")
    .filter((type) => filter === "All accounts" || filter === type)
    .map((type) => ({
      type,
      items: accounts.filter((account) => account.type === type),
    }))
    .filter(({ items }) => items.length > 0);

  if (selected) {
    return (
      <div className="fc-accounts">
        <style>{styles}</style>

        <button type="button" className="fca-back" onClick={() => setSelected(null)}>
          ← Back to Accounts
        </button>

        <header className="fca-heading">
          <h1>{selected.name}</h1>
          <p className="fca-muted">{accountDescription(selected) || selected.type}</p>
        </header>

        <section className="fca-card fca-detail-summary" aria-label="Account summary">
          <p className="fca-muted">{balanceLabel(selected)}</p>
          <strong className="fca-value">{formatBalance(selected.balance)}</strong>
          <AccountStatus status={selected.status} />
        </section>

        <section className="fca-card fca-detail-activity">
          <h2>Recent activity</h2>
          <p className="fca-muted fca-note">
            No transaction history is available for this sample account.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="fc-accounts">
      <style>{styles}</style>

      <header className="fca-heading">
        <h1>Your accounts</h1>
        <p className="fca-muted">A clear view of your connected accounts and balances.</p>
      </header>

      <section className="fca-summary" aria-label="Account totals">
        <div className="fca-card fca-highlight">
          <p className="fca-muted">Connected cash accounts</p>
          <strong className="fca-value">{currency.format(cashTotal)}</strong>
          <p className="fca-muted">{connectedCash.length} cash accounts · CAD</p>
        </div>

        <div className="fca-card">
          <p className="fca-muted">Credit card amount owed</p>
          <strong className="fca-value">{currency.format(cardTotal)}</strong>
          <p className="fca-muted">Separate from connected cash</p>
        </div>

        <div className="fca-card">
          <p className="fca-muted">Needs attention</p>
          <strong className="fca-value">{needsAttention.length} account</strong>
          <p className="fca-muted">Business savings · Reconnection needed</p>
        </div>
      </section>

      <div className="fca-layout">
        <section className="fca-card fca-list" aria-label="Account list">
          <div className="fca-filters" role="group" aria-label="Filter by account type">
            {filters.map((option) => (
              <button
                key={option}
                type="button"
                className="fca-filter"
                aria-pressed={filter === option}
                onClick={() => setFilter(option)}
              >
                {option}
              </button>
            ))}
          </div>

          {groups.map(({ type, items }) => (
            <section className="fca-group" key={type} aria-label={type}>
              <h2>{type}</h2>

              {items.map((account) => (
                <button
                  className="fca-row"
                  type="button"
                  key={account.id}
                  onClick={() => setSelected(account)}
                >
                  <span className="fca-icon"><img src={accountsIcon} alt="" /></span>
                  <span className="fca-row-name">
                    {account.name}
                    <small className="fca-muted">
                      {accountDescription(account) || account.type}
                    </small>
                    <AccountStatus status={account.status} />
                  </span>
                  <span className="fca-row-amount">
                    {formatBalance(account.balance)}
                    {account.type === "Credit cards" && (
                      <small className="fca-muted">Amount owed</small>
                    )}
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
              ))}
            </section>
          ))}

          {groups.length === 0 && (
            <p className="fca-empty fca-muted">No accounts in this category.</p>
          )}
        </section>

        <section className="fca-card" aria-labelledby="fca-cash">
          <h2 id="fca-cash">Your connected cash</h2>
          <p className="fca-muted fca-note">Where the {currency.format(cashTotal)} is held.</p>

          <div className="fca-track" aria-hidden="true">
            {connectedCash.map((account) => (
              <span key={account.id} style={{ flexGrow: account.balance ?? 0 }} />
            ))}
          </div>

          <dl className="fca-cash-list">
            {connectedCash.map((account) => (
              <div key={account.id}>
                <dt className="fca-muted">{account.name}</dt>
                <dd>{formatBalance(account.balance)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {needsAttention.length > 0 && (
        <section className="fca-card fca-attention" aria-label="Connection status">
          <h2>One account needs attention</h2>
          <p className="fca-note">
            Business savings •7302 needs to reconnect to refresh its balance.
          </p>
        </section>
      )}

      <p className="fca-muted fca-note">Sample data · All amounts in CAD</p>
    </div>
  );
}