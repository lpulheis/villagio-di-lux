import test from 'node:test';
import assert from 'node:assert/strict';

import { findUsernameEmailMatches, getUsernameEmailCandidates } from './usernameLogin.js';

test('username resolves to the local part of an email using case-insensitive matching', () => {
  assert.deepEqual(
    findUsernameEmailMatches(['luiz@email.com.br', 'maria@villagiodilux.com.br'], ' Luiz '),
    ['luiz@email.com.br'],
  );
});

test('username does not resolve when multiple accounts share the same local part', () => {
  assert.deepEqual(
    findUsernameEmailMatches(['luiz@email.com.br', 'luiz@outrodominio.com'], 'luiz'),
    ['luiz@email.com.br', 'luiz@outrodominio.com'],
  );
});

test('username lookup does not treat an email address as a username', () => {
  assert.deepEqual(findUsernameEmailMatches(['luiz@email.com.br'], 'luiz@email.com.br'), []);
});

test('username login uses a unique email match from Supabase regardless of its domain', () => {
  assert.deepEqual(
    getUsernameEmailCandidates(' Luiz ', ['luiz@email.com.br', 'maria@villagiodilux.com.br']),
    ['luiz@email.com.br'],
  );
});

test('username login falls back to supported portal domains when the Admin API is unavailable', () => {
  assert.deepEqual(getUsernameEmailCandidates('LUiz', null), [
    'luiz',
    'luiz@villagio.com',
    'luiz@villagiodilux.com.br',
    'luiz@villagio.local',
  ]);
});

test('username login rejects ambiguous local parts instead of choosing an account', () => {
  assert.deepEqual(
    getUsernameEmailCandidates('luiz', ['luiz@email.com.br', 'luiz@outrodominio.com']),
    [],
  );
});

test('email login keeps the provided email as the only candidate', () => {
  assert.deepEqual(getUsernameEmailCandidates(' Luiz@Email.com.br ', null), ['luiz@email.com.br']);
});
