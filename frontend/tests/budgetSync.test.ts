import assert from 'node:assert/strict';
import test from 'node:test';
import { budgetSyncMessage, syncBudgetAccounts } from '../src/budgetSync.ts';
import type { LinkedAccount } from '../src/plaid.ts';

const account = (id: string, connectionId = 'bank-a', extra: Partial<LinkedAccount> = {}): LinkedAccount => ({
  id, connectionId, name: id, mask: '0000', currency: 'CAD', accountType: 'chequing', institution: connectionId,
  connectionStatus: 'connected', currentBalance: '1000', availableBalance: '1000', balanceUpdatedAt: null, ...extra,
});
const update = { added: 2, modified: 1, removed: 1, skipped: 0, updateStatus: 'HISTORICAL_UPDATE_COMPLETE' };

test('budget refresh syncs each selected bank once and leaves unrelated banks alone', async () => {
  const calls: string[] = [];
  const result = await syncBudgetAccounts([account('checking'), account('card', 'bank-a', { accountType: 'credit_card' }), account('unselected', 'bank-b')],
    ['checking', 'card'], async id => { calls.push(id); return update; });
  assert.deepEqual(calls, ['bank-a']);
  assert.equal(result.banks, 1);
  assert.deepEqual([result.added, result.modified, result.removed], [2, 1, 1]);
  assert.deepEqual(result.failures, []);
  assert.match(budgetSyncMessage(result), /2 added, 1 updated, 1 removed/);
});

test('a partial bank failure retains successful updates and checks the remaining selected banks', async () => {
  const calls: string[] = [];
  const result = await syncBudgetAccounts([account('a'), account('b', 'bank-b'), account('c', 'bank-c')], ['a', 'b', 'c'], async id => {
    calls.push(id);
    if (id === 'bank-b') throw new TypeError('Failed to fetch');
    return { ...update, updateStatus: id === 'bank-c' ? 'INITIAL_UPDATE_COMPLETE' : update.updateStatus };
  });
  assert.deepEqual(calls, ['bank-a', 'bank-b', 'bank-c']);
  assert.equal(result.banks, 2);
  assert.equal(result.added, 4);
  assert.equal(result.waiting, true);
  assert.match(result.failures[0], /Unable to sync bank-b.*Check Connection/);
  assert.match(budgetSyncMessage(result), /history is still loading/);
});

test('reconnection, missing accounts and unsupported accounts do not produce false sync success', async () => {
  let calls = 0;
  const result = await syncBudgetAccounts([account('a', 'bank-a', { connectionStatus: 'reconnect_required' }),
    account('usd', 'bank-b', { currency: 'USD' }), account('investment', 'bank-c', { accountType: 'investment' })],
  ['a', 'missing', 'usd', 'investment'], async () => { calls++; return update; });
  assert.equal(calls, 0);
  assert.equal(result.banks, 0);
  assert.equal(result.failures.length, 2);
  assert.match(budgetSyncMessage(result), /sync did not complete/);
  assert.match(budgetSyncMessage(result), /needs reconnection/);
});

test('a plan without selected accounts can reload without attempting bank requests', async () => {
  const result = await syncBudgetAccounts([account('a')], [], async () => { throw new Error('Unexpected sync'); });
  assert.equal(result.banks, 0);
  assert.deepEqual(result.failures, []);
  assert.equal(budgetSyncMessage(result), 'No banks needed syncing.');
});

test('aborting a refresh prevents later banks from being requested', async () => {
  const controller = new AbortController();
  const calls: string[] = [];
  await assert.rejects(syncBudgetAccounts([account('a'), account('b', 'bank-b')], ['a', 'b'], async id => {
    calls.push(id); controller.abort(); return update;
  }, controller.signal), { name: 'AbortError' });
  assert.deepEqual(calls, ['bank-a']);
});

test('invalid bank counters are reported as a failure rather than a successful refresh', async () => {
  const result = await syncBudgetAccounts([account('a')], ['a'], async () => ({ ...update, added: -1 }));
  assert.equal(result.banks, 0);
  assert.equal(result.added, 0);
  assert.match(result.failures[0], /invalid sync result/);
});
