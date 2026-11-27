import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from './app.ts';
import type { RsvpStore } from './rsvp.ts';
import { memoryStore } from './test-support.ts';

test('HTTP lifecycle: private cookie, save, reload, isolation, edits and request rejection', async (context) => {
  const store = memoryStore();
  const { records } = store;
  const app = createApp(store, {
    production: false,
    serverless: false,
    encryptionKey: randomBytes(32),
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(
    () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  );
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const initial = await fetch(`${url}/api/me`);
  assert.deepEqual(await initial.json(), { rsvp: null });
  assert.equal(initial.headers.get('cache-control'), 'no-store');
  const setCookie = initial.headers.get('set-cookie')!;
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);
  const cookie = setCookie.split(';')[0]!;
  const headers = { cookie, 'Content-Type': 'application/json' };
  const input = { name: 'Pessoa Teste', attending: true, adcMember: false, cpf: '52998224725' };
  const save = await fetch(`${url}/api/rsvp`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(input),
  });
  assert.equal(save.status, 200);
  const saved: unknown = await save.json();
  assert.deepEqual(saved, {
    name: input.name,
    attending: true,
    adcMember: false,
    dietaryPreference: null,
    cpfStored: true,
  });
  assert.equal(JSON.stringify([...records.values()]).includes(input.cpf), false);
  assert.equal(records.has(cookie.split('=')[1]!), false);
  const reload = await fetch(`${url}/api/me`, { headers: { cookie } });
  assert.deepEqual(await reload.json(), { rsvp: saved });
  const stranger = await fetch(`${url}/api/me`);
  assert.deepEqual(await stranger.json(), { rsvp: null });
  const declined = { name: input.name, attending: false, adcMember: null };
  const edit = await fetch(`${url}/api/rsvp`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(declined),
  });
  assert.deepEqual(await edit.json(), { ...declined, dietaryPreference: null, cpfStored: false });
  assert.equal(records.size, 1);
  assert.equal([...records.values()][0]!.cpfEncrypted, null);
  const invalid = await fetch(`${url}/api/rsvp`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ ...input, cpf: '11111111111' }),
  });
  assert.equal(invalid.status, 422);
  const crossSite = await fetch(`${url}/api/rsvp`, {
    method: 'PUT',
    headers: { ...headers, origin: 'https://other.example' },
    body: JSON.stringify(input),
  });
  assert.equal(crossSite.status, 403);
  const missingCookie = await fetch(`${url}/api/rsvp`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  assert.equal(missingCookie.status, 428);
  const malformed = await fetch(`${url}/api/rsvp`, { method: 'PUT', headers, body: '{"cpf":' });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { error: 'JSON inválido.' });
  const oversized = await fetch(`${url}/api/rsvp`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ name: 'x'.repeat(5000) }),
  });
  assert.equal(oversized.status, 413);
  const publicList = await fetch(`${url}/api/results`, { headers: { cookie } });
  assert.equal(publicList.status, 404);
});

test('production cookie is secure and server failures are explicit and redacted', async (context) => {
  const store: RsvpStore = {
    async get() {
      return null;
    },
    async update() {
      throw new Error('database detail with personal data');
    },
    async close() {},
  };
  const app = createApp(store, {
    production: true,
    serverless: false,
    encryptionKey: randomBytes(32),
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(
    () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  );
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const initial = await fetch(`${url}/api/me`);
  const cookie = initial.headers.get('set-cookie')!;
  assert.match(cookie, /^__Host-gtg_rsvp=/);
  assert.match(cookie, /; Secure/);
  const response = await fetch(`${url}/api/rsvp`, {
    method: 'PUT',
    headers: { cookie: cookie.split(';')[0]!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Pessoa Teste', attending: true, adcMember: true }),
  });
  assert.equal(response.status, 500);
  const body = await response.text();
  assert.equal(body.includes('personal data'), false);
  assert.match(body, /Não foi possível/);
});
