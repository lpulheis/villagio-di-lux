import test from 'node:test';
import assert from 'node:assert/strict';
import type { VercelRequest, VercelResponse } from '@vercel/node';

import handler from '../../api/auth/login.js';

const requestLogin = async (method: string, body: unknown) => {
  const response = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    setHeader(name: string, value: string) {
      this.headers[name] = value;
      return this;
    },
    status(statusCode: number) {
      this.statusCode = statusCode;
      return this;
    },
    json(value: unknown) {
      this.body = value;
      return this;
    },
  };

  await handler(
    { method, body } as VercelRequest,
    response as unknown as VercelResponse,
  );
  return response;
};

test('login endpoint returns JSON for invalid methods', async () => {
  const response = await requestLogin('GET', {});

  assert.equal(response.statusCode, 405);
  assert.deepEqual(response.body, { message: 'Método não permitido.' });
  assert.equal(response.headers['Cache-Control'], 'no-store');
});

test('login endpoint returns JSON when credentials are missing', async () => {
  const response = await requestLogin('POST', {});

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, { message: 'Usuário e senha são obrigatórios.' });
});
