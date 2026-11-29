const test = require('node:test');
const assert = require('node:assert/strict');
const { configuredMailer, passwordChangeNotice } = require('./account-flows');

test('inbox transport sends the correct subject, recipient and one-time link for each flow', async () => {
  const payloads = [];
  const mailer = configuredMailer({ apiKey: 'fixture', from: 'sender@example.invalid', fetcher: async (_, options) => {
    payloads.push(JSON.parse(options.body));
    return { ok: true };
  } });
  const address = 'qa@example.invalid';
  for (const kind of ['verify', 'reset']) await mailer(address, kind, 'https://example.invalid/#' + kind + '=fixture');
  assert.equal(await passwordChangeNotice(mailer, address), 'inbox');
  assert.deepEqual(payloads.map(p => p.subject), ['Verify your FinClear email', 'Reset your FinClear password', 'Your FinClear password was changed']);
  for (const body of payloads) assert.deepEqual(body.to, [address]);
  assert.match(payloads[0].text, /#verify=fixture/);
  assert.match(payloads[1].text, /#reset=fixture/);
  assert.doesNotMatch(payloads[2].text, /https?:|undefined/);
});

test('development logging is explicit and a failed confirmation leaves the password change successful', async () => {
  assert.equal(configuredMailer({ devLinks: true }).mode, 'development');
  assert.equal(configuredMailer({ production: true, devLinks: true }).mode, 'unavailable');
  const failing = configuredMailer({ apiKey: 'fixture', from: 'sender', fetcher: async () => ({ ok: false }) });
  assert.equal(await passwordChangeNotice(failing, 'qa@example.invalid'), 'unavailable');
});
