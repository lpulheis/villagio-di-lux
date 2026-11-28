import test from 'node:test';
import assert from 'node:assert/strict';

import { findUsernameEmailMatches } from './usernameLogin.js';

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
