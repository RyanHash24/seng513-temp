import { useEffect, useRef, useState, type ReactNode } from 'react';
import './RetryButton.css';

export default function RetryButton({ onClick, loading = false, loadingLabel = 'Trying again…', disabled = false, className, children }: {
  onClick: () => void;
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [acknowledging, setAcknowledging] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const busy = loading || acknowledging;

  function retry() {
    if (disabled || loading || timer.current) return;
    setAcknowledging(true);
    // Keep immediate offline failures visible long enough to acknowledge the click.
    timer.current = setTimeout(() => {
      timer.current = null;
      setAcknowledging(false);
    }, 600);
    onClick();
  }

  return <button type="button" className={className} disabled={disabled || busy} aria-busy={busy} onClick={retry}>
    {busy && <span className="fc-retry-spinner" aria-hidden="true" />}
    <span aria-live="polite" aria-atomic="true">{busy ? loadingLabel : children}</span>
  </button>;
}
