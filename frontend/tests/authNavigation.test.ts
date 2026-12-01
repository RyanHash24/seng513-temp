import assert from 'node:assert/strict';
import test from 'node:test';
import { authBackLabel, authNavigation, initialAuthNavigation } from '../src/authNavigation.ts';

test('login to signup returns to login, then landing', () => {
  let state = authNavigation(initialAuthNavigation(''), { type: 'navigate', screen: 'login' });
  state = authNavigation(state, { type: 'navigate', screen: 'signup' });
  assert.equal(authBackLabel(state.history), 'Back to log in');
  state = authNavigation(state, { type: 'back' });
  assert.equal(state.screen, 'login');
  assert.equal(authBackLabel(state.history), 'Back to home');
  assert.deepEqual(authNavigation(state, { type: 'back' }), initialAuthNavigation(''));
});

test('signup to login returns to signup, then landing', () => {
  let state = authNavigation(initialAuthNavigation(''), { type: 'navigate', screen: 'signup' });
  state = authNavigation(state, { type: 'navigate', screen: 'login' });
  assert.equal(authBackLabel(state.history), 'Back to create account');
  state = authNavigation(state, { type: 'back' });
  assert.equal(state.screen, 'signup');
  assert.equal(authBackLabel(state.history), 'Back to home');
  assert.deepEqual(authNavigation(state, { type: 'back' }), initialAuthNavigation(''));
});

test('repeated switching unwinds in order and going home clears previous pages', () => {
  let state = initialAuthNavigation('');
  for (const screen of ['login', 'signup', 'login', 'signup'] as const) state = authNavigation(state, { type: 'navigate', screen });
  for (const screen of ['login', 'signup', 'login', 'home']) {
    state = authNavigation(state, { type: 'back' });
    assert.equal(state.screen, screen);
  }
  state = authNavigation(state, { type: 'navigate', screen: 'signup' });
  assert.deepEqual(authNavigation(state, { type: 'navigate', screen: 'home' }), initialAuthNavigation(''));
});

test('sign-out resets page history and OAuth entry points retain their destinations', () => {
  const previous = authNavigation(initialAuthNavigation(''), { type: 'navigate', screen: 'signup' });
  const signedOut = authNavigation(previous, { type: 'reset', screen: 'login' });
  assert.equal(authBackLabel(signedOut.history), 'Back to home');
  assert.equal(initialAuthNavigation('#google-signup').screen, 'signup');
  assert.equal(initialAuthNavigation('#google-error').screen, 'login');
  assert.equal(initialAuthNavigation('#onboarding').screen, 'plan');
});

test('returning from account recovery keeps the preceding public page', () => {
  let state = authNavigation(initialAuthNavigation(''), { type: 'navigate', screen: 'signup' });
  state = authNavigation(state, { type: 'navigate', screen: 'login' });
  state = authNavigation(state, { type: 'replace', screen: 'login' });
  assert.equal(authBackLabel(state.history), 'Back to create account');
  assert.equal(authNavigation(state, { type: 'back' }).screen, 'signup');
});
