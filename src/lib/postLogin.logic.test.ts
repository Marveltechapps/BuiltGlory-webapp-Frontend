import assert from 'node:assert/strict';
import { test } from 'node:test';
import { postLoginHref } from './postLogin';

test('a completed sign-in opens Home, not the page that sent the user to login', () => {
  assert.equal(postLoginHref(false), '/');
});

test('an account without a name finishes setup instead of returning to a previous route', () => {
  assert.equal(postLoginHref(true), '/onboarding?stage=setup');
});
