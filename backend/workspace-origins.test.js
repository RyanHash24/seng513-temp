const test = require('node:test');
const assert = require('node:assert/strict');
const { frontendOrigins, workspaceOrigin } = require('./workspace-origins');

test('only a configured LAN origin is allowed for phone QA in development Sandbox', () => {
  const primary = 'http://localhost:5173', phone = 'http://192.168.1.5:5175';
  assert.deepEqual(frontendOrigins(primary,false,false,'sandbox',phone), [primary, phone]);
  for (const bad of ['http://192.168.example.org', 'http://localhost:5173', phone + '/path', 'http://10.1.2.3@outside.example'])
    assert.throws(() => frontendOrigins(primary,false,false,'sandbox',bad));
  assert.deepEqual(frontendOrigins(primary,false,true,'sandbox',phone), [primary]);
  assert.deepEqual(frontendOrigins(primary,false,false,'production',phone), [primary]);
});

test('bank workspace links accept explicit HTTPS or local development origins', () => {
  for (const bad of ['http://bank.example', 'https://user@bank.example', 'https://bank.example/path', 'javascript:void(0)'])
    assert.equal(workspaceOrigin(bad), null);
  assert.equal(workspaceOrigin('https://bank.example/'), 'https://bank.example');
  assert.equal(workspaceOrigin('http://localhost:5174'), 'http://localhost:5174');
});
test('demo session hosts are opt-in and limited to local Sandbox', () => {
  const origin = 'http://localhost:5173';
  assert.deepEqual(frontendOrigins(origin,true,false,'sandbox'), [origin, ...['free','trial','premium'].map(r => 'http://'+r+'.localhost:5173')]);
  for (const [flag, prod, env] of [[false,false,'sandbox'],[true,true,'sandbox'],[true,false,'production']])
    assert.deepEqual(frontendOrigins(origin,flag,prod,env),[origin]);
  assert.deepEqual(frontendOrigins('https://bank.example',true,false,'sandbox'),['https://bank.example']);
});
