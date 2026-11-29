import type { PlaidEnvironment } from './plaid';

export async function downloadBudgetReport(userId: string, environment: PlaidEnvironment, period: Record<string, string>, filename: string) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const response = await fetch(`/api/reports/monthly?${new URLSearchParams({ ...period, timeZone })}`, {
    credentials: 'same-origin', cache: 'no-store',
    headers: { Accept: 'application/pdf', 'X-Plaid-Environment': environment, 'X-FinClear-User': userId },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Unable to download your monthly report.');
  }
  if (!response.headers.get('Content-Type')?.startsWith('application/pdf')) {
    throw new Error('The server returned an invalid report. Please try again.');
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
