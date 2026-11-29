const test = require('node:test');
const assert = require('node:assert/strict');
const { frontendOrigins, workspaceOrigin } = require('./workspace-origins');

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
