import assert from 'node:assert/strict';
import test from 'node:test';
import { requestError } from '../src/requestError.ts';

test('browser network failures include the requested action and consistent connection guidance', () => {
  for (const message of ['Failed to fetch', 'Failed to fetch.', 'Load failed',
    'NetworkError when attempting to fetch resource.', 'Network request failed', 'fetch failed']) {
    for (const action of ['Unable to load activity.', 'Unable to download your monthly report.', 'Unable to sync bank transactions.']) {
      assert.equal(requestError(new TypeError(message), action), `${action} Failed to fetch. Check Connection and try again.`);
    }
  }
});

test('validation, permission, cancellation and already-formatted errors retain their meaning', () => {
  const action = 'Unable to save your budget.';
  for (const message of ['Left to assign must be exactly $0.00 before saving.', 'Please log in again.',
    'Your plan does not allow this report.', `${action} Failed to fetch. Check Connection and try again.`])
    assert.equal(requestError(new Error(message), action), message);
  const cancelled = Object.assign(new Error('Failed to fetch'), { name: 'AbortError' });
  assert.equal(requestError(cancelled, action), 'Failed to fetch');
  assert.equal(requestError(null, action), action);
});
