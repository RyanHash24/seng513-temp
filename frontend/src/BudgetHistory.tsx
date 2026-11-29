import { useEffect, useState } from 'react';
import { downloadBudgetReport } from './downloadBudgetReport';
import type { PlaidEnvironment } from './plaid';

type Cycle = { start: string; end: string };
type Detail = Cycle & { limit: number; spent: number; categories: { name: string; limit: number; spent: number }[] };
const money = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', dateStyle: 'medium' });
const label = (cycle: Cycle) => [cycle.start, cycle.end].map(day => date.format(new Date(day + 'T00:00:00Z'))).join(' – ');

export default function BudgetHistory(props: { userId: string; environment: PlaidEnvironment; allowed: boolean; onViewPlans: () => void }) {
  const [expanded, setExpanded] = useState(false);
  return <section className="budget-panel budget-history"><h3>Budget history</h3>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Close history' : 'View previous cycles'}</button>
    {expanded && <HistoryPeriods {...props} />}
  </section>;
}

function HistoryPeriods({ userId, environment, allowed, onViewPlans }: { userId: string; environment: PlaidEnvironment; allowed: boolean; onViewPlans: () => void }) {
  const [pages, setPages] = useState<string[]>(['']);
  const before = pages[pages.length - 1];
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [selected, setSelected] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(true);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setBusy(true); setError(''); setDownloadError(''); setDetail(null);
      const params = new URLSearchParams({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      if (before && !selected) params.set('before', before);
      const suffix = selected ? '/' + selected : '';
      try {
        const response = await fetch('/api/budget-plan/history' + suffix + '?' + params, { signal: controller.signal, cache: 'no-store',
          headers: { 'X-FinClear-User': userId, 'X-Plaid-Environment': environment } });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Budget history is unavailable.');
        if (controller.signal.aborted) return;
        if (selected) setDetail(data);
        else { setCycles(data.cycles); setNext(data.next); }
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load budget history.');
      } finally { if (!controller.signal.aborted) setBusy(false); }
    }
    void load();
    return () => controller.abort();
  }, [userId, environment, selected, before, retry]);

  async function download(cycle: Cycle) {
    setDownloadBusy(true); setDownloadError('');
    try { await downloadBudgetReport(userId, environment, { cycleEnd: cycle.end }, `FinClear_Budget_Cycle_${cycle.start}_${cycle.end}.pdf`); }
    catch (cause) { setDownloadError(cause instanceof Error ? cause.message : 'Unable to download this report.'); }
    finally { setDownloadBusy(false); }
  }
  if (busy) return <p role="status">Loading budget history…</p>;
  if (error) return <div role="alert"><p>{error}</p><button onClick={() => setRetry(n => n + 1)}>Try again</button>{selected && <button onClick={() => setSelected('')}>Back to periods</button>}</div>;
  if (detail) return <div>
    <h4>{label(detail)}</h4>
    <dl className="budget-history-totals">{[['Allocated', detail.limit], ['Spent', detail.spent], ['Remaining', detail.limit - detail.spent]].map(([title, value]) =>
      <div key={title}><dt>{title}</dt><dd>{money.format(Number(value) / 100)}</dd></div>)}</dl>
    <table><caption>Spending by category</caption><thead><tr><th>Category</th><th>Allocated</th><th>Spent</th></tr></thead>
      <tbody>{detail.categories.map(c => <tr key={c.name}><th scope="row">{c.name}</th><td>{money.format(c.limit / 100)}</td><td>{money.format(c.spent / 100)}</td></tr>)}</tbody></table>
    <button disabled={downloadBusy} onClick={() => allowed ? void download(detail) : onViewPlans()}>{allowed ? 'Download cycle PDF' : 'View plans for PDF reports'}</button>
    {downloadError && <p role="alert">{downloadError}</p>}
    <button onClick={() => setSelected('')}>Back to periods</button>
  </div>;
  return <div>{cycles.length ? <ul>{cycles.map(c => <li key={c.end}><button onClick={() => setSelected(c.end)}>{label(c)}</button></li>)}</ul>
    : <p>Completed budget periods will appear here after your first cycle ends.</p>}
    {next && <button onClick={() => setPages(p => [...p, next])}>Older periods</button>}
    {pages.length > 1 && <button onClick={() => setPages(p => p.slice(0, -1))}>Newer periods</button>}
  </div>;
}
