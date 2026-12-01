import RetryButton from './RetryButton';
export default function BudgetLoadError({ error, onRetry, loading = false }: { error: string; onRetry: () => void; loading?: boolean }) {
  const connectionFailure = /failed to fetch|networkerror|load failed|network request failed|cannot reach/i.test(error);
  return <section className="budget-panel budget-load-error" role="alert" aria-label="Failed to load budget">
    <span className="budget-load-error-icon" aria-hidden="true">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" /><path d="M12 7v6m0 4h.01" />
      </svg>
    </span>
    <h2>Failed to load budget</h2>
    <p>{connectionFailure ? 'Check your connection and try again.' : error}</p>
    <RetryButton className="budget-report-button" onClick={onRetry} loading={loading} loadingLabel="Loading budget…">Retry loading budget</RetryButton>
  </section>;
}
