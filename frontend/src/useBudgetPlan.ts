import { requestError } from './requestError';
import { useCallback, useEffect, useRef, useState } from 'react';
import { budgetStorageKey, loadBudgetPlan, type BudgetPlan } from './budgetState';
import type { PlanEditorState } from './budgetEditorState';
import type { PlaidEnvironment } from './plaid';

export type BudgetVersion = { revision: number; environment: PlaidEnvironment };
type Snapshot = BudgetVersion & { plan: BudgetPlan | null; scheduledPlans: BudgetPlan[]; hasHistory: boolean; previousPlan: BudgetPlan | null; draft?: { id: string; baseRevision: number; savedAt: string; editor: PlanEditorState & { imported: boolean } } };

async function requestPlan(userId: string, options: RequestInit = {}, path = ''): Promise<Snapshot> {
  const response = await fetch('/api/budget-plan' + path + (!options.body ? '?' + new URLSearchParams({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) : ''), {
    ...options, cache: 'no-store', credentials: 'same-origin',
    headers: { Accept: 'application/json', 'X-FinClear-User': userId,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || !['sandbox', 'production'].includes(data.environment) ||
    !Number.isSafeInteger(data.revision) || !Array.isArray(data.scheduledPlans))
    throw Object.assign(new Error(data?.error || 'Your budget could not be confirmed. Please try again.'), { status: response.status });
  // Older saved replacement drafts now continue through the standard edit flow.
  if (data.draft?.editor?.mode === 'replace') data.draft.editor.mode = 'edit';
  return data;
}

// Workspace is keyed by signed-in user. Budget and Overview share this snapshot.
export function useBudgetPlan(userId: string, visible: boolean) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [legacy, setLegacy] = useState(() => loadBudgetPlan(userId));
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const mutation = useRef(0);
  const reload = useCallback(() => {
    setRefreshing(true);
    setAttempt(value => value + 1);
  }, []);
  const accept = useCallback((next: Snapshot) => {
    setSnapshot(current => current && current.environment === next.environment && current.revision > next.revision ? current : next);
    setError('');
  }, []);

  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    let busy = false;
    async function refresh() {
      if (document.hidden || busy) return;
      busy = true;
      setRefreshing(true);
      const version = mutation.current;
      try {
        const next = await requestPlan(userId, { signal: controller.signal });
        if (!controller.signal.aborted && version === mutation.current) accept(next);
      } catch (cause) {
        if (!controller.signal.aborted && version === mutation.current) {
          if (cause instanceof Error && 'status' in cause && [401, 403, 409].includes(Number(cause.status))) setSnapshot(null);
          setError(requestError(cause, 'Unable to refresh your budget.'));
        }
      } finally {
        busy = false;
        if (!controller.signal.aborted) setRefreshing(false);
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [accept, attempt, userId, visible]);

  async function save(plan: BudgetPlan, base: BudgetVersion, imported: boolean, draftId?: string, operation: PlanEditorState['mode'] = 'edit', target?: PlanEditorState['target']) {
    let next: Snapshot;
    try {
      next = await requestPlan(userId, { method: 'PUT', body: JSON.stringify({
        environment: base.environment, revision: base.revision, plan, draftId, operation, target,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }) });
    } catch (cause) {
      reload();
      throw cause;
    }
    mutation.current++;
    accept(next);
    if (imported && legacy) {
      // Only retire the exact browser copy reviewed after the server acknowledges it.
      try {
        if (JSON.stringify(loadBudgetPlan(userId)) === JSON.stringify(legacy))
          localStorage.removeItem(budgetStorageKey(userId));
      } catch { /* The server copy is already durable when browser storage is unavailable. */ }
      setLegacy(null);
    }
  }
  async function writeDraft(base: BudgetVersion, draftId: string | null, editor?: PlanEditorState & { imported: boolean }) {
    try {
      const result = await requestPlan(userId, { method: editor ? 'PUT' : 'DELETE',
        body: JSON.stringify({ environment: base.environment, revision: base.revision, draftId, editor,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) }, '/draft');
      mutation.current++;
      accept(result);
    } finally { reload(); }
  }
  async function cancelScheduled(plan: BudgetPlan, base: BudgetVersion) {
    const result = await requestPlan(userId, { method: 'PUT', body: JSON.stringify({
      ...base, operation: 'cancel', target: { id: plan.id, start: plan.start },
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }) });
    mutation.current++; accept(result);
  }
  return { snapshot, legacy, error, refreshing, reload, save, writeDraft, cancelScheduled };
}
export type SavedBudget = ReturnType<typeof useBudgetPlan>;
