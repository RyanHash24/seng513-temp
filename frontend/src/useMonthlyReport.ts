import { useCallback, useEffect, useState } from 'react';
import { plaidStatus } from './plaid';
import { validateMonthlyReport, type MonthlyReport } from './monthlyReportData';
import { requestError } from './requestError';

export function useMonthlyReport(userId: string, month: string) {
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt(value => value + 1), []);
  const [state, setState] = useState<{ userId: string; month: string; loading: boolean; report: MonthlyReport | null; error: string }>({
    userId, month, loading: true, report: null, error: '',
  });
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setState(previous => ({ userId, month, loading: true, report: null,
        error: previous.userId === userId && previous.month === month ? previous.error : '' }));
      try {
        const { environment } = await plaidStatus(controller.signal);
        const query = new URLSearchParams({ month, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
        const response = await fetch(`/api/reports/monthly/summary?${query}`, {
          credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
          headers: { Accept: 'application/json', 'X-FinClear-User': userId, 'X-Plaid-Environment': environment },
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error || 'Unable to load your monthly report. Please try again.');
        const report = validateMonthlyReport(data, month, userId, environment);
        if (!controller.signal.aborted) setState({ userId, month, loading: false, report, error: '' });
      } catch (cause) {
        if (!controller.signal.aborted) setState({ userId, month, loading: false, report: null,
          error: requestError(cause, 'Unable to load your monthly report.') });
      }
    }
    void load();
    return () => controller.abort();
  }, [userId, month, attempt]);
  return { ...(state.userId === userId && state.month === month ? state : { loading: true, report: null, error: '' }), reload };
}
