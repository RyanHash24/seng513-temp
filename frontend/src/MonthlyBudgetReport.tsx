import { requestError } from './requestError';
import { downloadBudgetReport } from './downloadBudgetReport';
import { useState } from 'react';
import { currentDay } from './budgetState';
import type { PlaidEnvironment } from './plaid';

export default function MonthlyBudgetReport({ userId, environment, allowed, onViewPlans }: { userId: string; environment: PlaidEnvironment; allowed: boolean; onViewPlans: () => void }) {
  const currentMonth = currentDay().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  async function download() {
    if (downloading) return;
    setDownloading(true);
    setError('');
    try {
      await downloadBudgetReport(userId, environment, { month }, `FinClear_Monthly_Budget_${month}.pdf`);
    } catch (cause) {
      setError(requestError(cause, 'Unable to download your monthly report.'));
    } finally {
      setDownloading(false);
    }
  }

  if (!allowed) return <section className="budget-panel budget-report">
    <h3>Monthly Budget Report</h3>
    <p>Monthly PDF reports are available with trial and Premium access.</p>
    <button type="button" className="budget-report-button" onClick={onViewPlans}>View plans</button>
  </section>;
  return <section className="budget-panel budget-report">
    <h3>Monthly Budget Report</h3>
    <p>Download a PDF of your personal account transactions, income and spending for a calendar month.</p>

    <label className="budget-report-month">
      Report month
      <input type="month" value={month} max={currentMonth} disabled={downloading}
        onChange={event => { setMonth(event.target.value); setError(''); }} />
    </label>
    <button type="button" className="budget-report-button" disabled={downloading || !month}
      onClick={download}>{downloading ? 'Preparing Report...' : 'Download Monthly Report'}</button>
    {error && <p className="budget-report-error" role="alert">{error}</p>}
  </section>;
}
