import { requestError } from './requestError';
import { useEffect, useState } from 'react';
import { plaidStatus, type PlaidStatus } from './plaid';

export function usePlaidStatus(supplied?: PlaidStatus) {
  const [status, setStatus] = useState<PlaidStatus | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (supplied) return;
    const controller = new AbortController();
    void plaidStatus(controller.signal).then(value => {
      if (!controller.signal.aborted) setStatus(value);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(requestError(cause, 'Unable to load bank connection settings.'));
    });
    return () => controller.abort();
  }, [supplied]);
  return { status: supplied || status, error };
}
