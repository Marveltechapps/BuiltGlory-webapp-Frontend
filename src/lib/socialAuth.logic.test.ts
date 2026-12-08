import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appleCancelled, appleName, isSocialPhoneRequired, isSocialSession, newNonce } from './socialAuth';
import type { SocialLoginResult } from '../types/user';

test('tells a session apart from a phone-verification step', () => {
  const session = { accessToken: 'a', refreshToken: 'r', expiresInSeconds: 900 } as SocialLoginResult;
  const step = { needsPhoneVerification: true, socialToken: 't', expiresInSeconds: 900, profile: { provider: 'google', providerLabel: 'Google' } } as SocialLoginResult;
  assert.equal(isSocialSession(session), true);
  assert.equal(isSocialPhoneRequired(session), false);
  assert.equal(isSocialPhoneRequired(step), true);
  assert.equal(isSocialSession(step), false);
});

test('appleName keeps only the parts Apple sent', () => {
  assert.deepEqual(appleName({ name: { firstName: ' Kiran ', lastName: 'Das' } }), { firstName: 'Kiran', lastName: 'Das' });
  assert.deepEqual(appleName({ name: { firstName: 'Kiran' } }), { firstName: 'Kiran' });
  assert.equal(appleName({ email: 'x@privaterelay.appleid.com' }), undefined);
  assert.equal(appleName(undefined), undefined);
});

test('closing the Apple popup is not an error', () => {
  assert.equal(appleCancelled({ error: 'popup_closed_by_user' }), true);
  assert.equal(appleCancelled({ error: 'user_cancelled_authorize' }), true);
  assert.equal(appleCancelled({ error: 'invalid_client' }), false);
  assert.equal(appleCancelled(new Error('boom')), false);
});

test('nonces are 32 hex chars and unique', () => {
  const a = newNonce();
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.notEqual(a, newNonce());
});
