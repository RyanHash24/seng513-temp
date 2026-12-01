import { useState } from 'react';
import RetryButton from './RetryButton';
import { currentDay } from './budgetState';
import { downloadBudgetReport } from './downloadBudgetReport';
import { monthlyMoney, reportDate } from './monthlyReportData';
import { reportMonth } from './reportData';
import { requestError } from './requestError';
import { useMonthlyReport } from './useMonthlyReport';
import './BusinessReports.css';

type Props = { userId: string; canAccessReports: boolean; onViewPlans: () => void;
  onViewBudget: () => void; onViewAccounts: () => void };

export default function Reports(props: Props) {
  if (!props.canAccessReports) return <div className="fc-business-reports fc-monthly-reports">
    <header className="fcr-header"><div><h1>Reports</h1><p className="fcr-muted">Your income and spending, month by month.</p></div></header>
    <section className="fcr-card fcr-locked" aria-labelledby="fcr-locked-title">
      <span className="fcr-lock-icon" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3" /></svg></span>
      <span className="fcr-lock-label">TRIAL &amp; PREMIUM</span>
      <h2 id="fcr-locked-title">Unlock your monthly reports</h2>
      <p>Reports are locked on Free. Upgrade to see monthly income and spending summaries, category breakdowns and downloadable PDFs.</p>
      <button type="button" className="fcr-primary" onClick={props.onViewPlans}>View plans</button>
    </section>
  </div>;
  return <MonthlyReports {...props} />;
}

function MonthlyReports({ userId, onViewBudget, onViewAccounts }: Props) {
  const currentMonth = currentDay().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const { report, loading, error, reload } = useMonthlyReport(userId, month);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [downloaded, setDownloaded] = useState(false);

  async function download() {
    if (!report || downloading) return;
    setDownloading(true);
    setDownloadError('');
    setDownloaded(false);
    try {
      await downloadBudgetReport(userId, report.environment, { month }, `FinClear_Monthly_Budget_${month}.pdf`);
      setDownloaded(true);
    } catch (cause) {
      setDownloadError(requestError(cause, 'Unable to download your monthly report.'));
    } finally { setDownloading(false); }
  }

  return <div className="fc-business-reports fc-monthly-reports">
    <header className="fcr-header"><div><h1>Reports</h1><p className="fcr-muted">Your income and spending, month by month.</p></div>
      <div className="fcr-tools">
        <label className="fcr-month"><span>Report month</span><input type="month" aria-label="Report month" min="0001-01" max={currentMonth}
          value={month} disabled={downloading} onInput={event => {
            if (event.currentTarget.validity.valid && /^\d{4}-(0[1-9]|1[0-2])$/.test(event.currentTarget.value)) {
              setMonth(event.currentTarget.value); setDownloadError(''); setDownloaded(false);
            }
          }} /></label>
        <RetryButton onClick={reload} loading={loading} disabled={downloading} loadingLabel="Refreshing report…">Refresh report</RetryButton>
        <button type="button" className="fcr-primary" disabled={!report || loading || downloading}
          aria-busy={downloading} onClick={() => void download()}>{downloading ? 'Preparing PDF…' : 'Download monthly PDF'}</button>
      </div>
    </header>
    {downloadError && <section className="fcr-card fcr-state" role="alert"><h2>Couldn’t download your report</h2><p>{downloadError}</p>
      <RetryButton onClick={() => void download()} loading={downloading} disabled={!report || loading} loadingLabel="Preparing PDF…">Retry download</RetryButton></section>}
    {downloaded && <p className="fcr-download-status" role="status">PDF download requested for {reportMonth(month)}.</p>}
    {error && <section className="fcr-card fcr-state" role="alert"><h2>Unable to load reports</h2><p>{error}</p>
      <RetryButton className="fcr-primary" onClick={reload} loading={loading} loadingLabel="Loading report…">Try again</RetryButton></section>}
    {loading && !error && <section className="fcr-card fcr-state" role="status"><h2>Loading your report…</h2><p>{reportMonth(month)} · Personal account activity</p>
      <div className="fcr-loading-bars" aria-hidden="true"><span /><span /><span /></div></section>}
    {report && <>
      <section className="fcr-card fcr-period" aria-labelledby="fcr-period-title">
        <div><h2 id="fcr-period-title">{reportMonth(month)}</h2><p>{reportDate(report.periodStart)} – {reportDate(report.periodEnd)}</p>
          <p className="fcr-muted">{report.through < report.periodEnd ? `Month in progress · Posted activity through ${reportDate(report.through)}` : 'Completed calendar month'} · {report.transactionCount} posted transactions</p></div>
      </section>
      <p className="fcr-scope">Cash, chequing, savings and credit-card accounts marked personal in FinClear. Archived account history is included. Pending transactions, removed transactions, investments and accounts marked business are excluded.</p>
      {!report.transactionCount && <section className="fcr-card fcr-state"><h2>No posted activity this month</h2>
        <p>{report.accounts.length ? 'These accounts have no posted transactions in this calendar month. Choose another month or manage your accounts.' : 'Connect an account to start building your monthly reports.'}</p>
        <button type="button" onClick={onViewAccounts}>Manage accounts</button></section>}
      {report.currencies.map(total => {
        const metrics = [
          ['Income', total.incomeCents, 'Paychecks and other income'],
          ['Purchases', total.purchasesCents, 'Posted expenses before refunds'],
          ['Refunds', total.refundsCents, 'Returned purchases'],
          ['Net spending', total.netSpendingCents, 'Purchases minus refunds'],
          ['Net cash flow', total.netCashFlowCents, 'Income minus net spending'],
        ];
        const largest = total.categories.reduce((max, category) => BigInt(category.netSpendingCents) > max ? BigInt(category.netSpendingCents) : max, 1n);
        return <section className="fcr-currency" key={total.currency} aria-label={`${total.currency} monthly totals`}>
          <h2>{total.currency} monthly totals</h2>
          <div className="fcr-summary fcr-monthly-summary">{metrics.map(([label, cents, note]) => <article className={`fcr-card${label === 'Net cash flow' ? ' fcr-highlight' : ''}`} key={label}>
            <h3>{label}</h3><strong className={`fcr-amount${BigInt(cents) < 0n ? ' fcr-negative' : ''}`}>{monthlyMoney(cents, total.currency)}</strong><p className="fcr-muted">{note}</p>
          </article>)}</div>
          <section className="fcr-card fcr-table-card" aria-labelledby={`fcr-categories-${total.currency}`}>
            <header className="fcr-heading"><h2 id={`fcr-categories-${total.currency}`}>Spending by category</h2><span className="fcr-muted">{total.currency}</span></header>
            <p className="fcr-category-note fcr-muted">Purchases less refunds. Negative amounts mean refunds exceeded purchases in that category.</p>
            <div className="fcr-table-scroll" tabIndex={0} role="region" aria-label={`${total.currency} category spending`}><table className="fcr-table">
              <thead><tr><th scope="col">Category</th><th scope="col">Net spending</th></tr></thead>
              <tbody>{total.categories.length ? total.categories.map(category => <tr key={category.name}><th scope="row">{category.name}
                <div className="fcr-track" aria-hidden="true"><span className="fcr-fill" style={{ width: `${BigInt(category.netSpendingCents) > 0n ? Number(BigInt(category.netSpendingCents) * 10000n / largest) / 100 : 0}%` }} /></div>
              </th><td>{monthlyMoney(category.netSpendingCents, total.currency)}</td></tr>) : <tr><td colSpan={2}>No posted purchases or refunds this month.</td></tr>}</tbody>
              <tfoot><tr><th scope="row">Total net spending</th><td>{monthlyMoney(total.netSpendingCents, total.currency)}</td></tr></tfoot>
            </table></div>
          </section>
        </section>;
      })}
      <div className="fcr-content">
        <section className="fcr-card" aria-labelledby="fcr-accounts-title"><h2 id="fcr-accounts-title">Accounts covered by this report</h2>
          <p className="fcr-muted">The PDF uses the same personal account scope. Currencies are shown separately without conversion.</p>
          <ul className="fcr-accounts">{report.accounts.map(account => <li key={account.id}><div><strong>{account.name}{account.mask ? ` •${account.mask}` : ''}</strong>
            <p className="fcr-muted">{account.institution} · {account.currency}{account.archived ? ' · Archived' : ''}</p></div><span>{account.transactionCount} {account.transactionCount === 1 ? 'transaction' : 'transactions'}</span></li>)}</ul>
          {!report.accounts.length && <p className="fcr-muted">No eligible personal accounts.</p>}
          <button type="button" onClick={onViewAccounts}>Manage accounts</button>
        </section>
        <section className="fcr-card fcr-budget-context" aria-labelledby="fcr-budget-title"><h2 id="fcr-budget-title">How this relates to your budget</h2>
          <p className="fcr-muted">Reports cover calendar months. Your budget can use different dates and a smaller selection of accounts, so its spending total can differ.</p>
          {report.budget ? <>
            <p><strong>{reportDate(report.budget.start)} – {reportDate(report.budget.end)}</strong></p>
            <p className="fcr-muted">Budget snapshot through {reportDate(report.budget.asOf)} · {report.budget.accountCount} selected accounts · CAD</p>
            <dl className="fcr-budget-totals"><div><dt>Budget amount</dt><dd>{monthlyMoney(report.budget.limitCents, 'CAD')}</dd></div>
              <div><dt>Spent in budget cycle</dt><dd>{monthlyMoney(report.budget.spentCents, 'CAD')}</dd></div></dl>
          </> : <p>No active saved budget was found at this month’s cutoff. Your account report is still available.</p>}
          <button type="button" onClick={onViewBudget}>View Budget</button>
        </section>
      </div>
      <p className="fcr-footer">Income does not reduce budget spending. Transfers and credit-card payments are excluded from spending and net cash flow.
        {' '}Figures use saved account data. Refresh or sync accounts in Accounts to import newer bank activity.</p>
    </>}
  </div>;
}
