import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer as createHttpServer } from 'node:http';
import { test } from 'node:test';
import { createServer } from 'vite';
import viteConfig from '../vite.config.ts';
import { createApp } from './app.ts';
import { memoryStore } from './test-support.ts';

test('development proxy preserves the browser origin for RSVP requests', async (context) => {
  const api = createApp(memoryStore(), {
    production: false,
    serverless: false,
    encryptionKey: randomBytes(32),
  }).listen(0, '127.0.0.1');
  await once(api, 'listening');
  context.after(
    () =>
      new Promise<void>((resolve, reject) => {
        api.close((error) => (error ? reject(error) : resolve()));
      }),
  );
  const address = api.address();
  assert.ok(address && typeof address !== 'string');

  const proxyOptions = viteConfig.server?.proxy?.['/api'];
  assert.ok(proxyOptions && typeof proxyOptions === 'object');
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    server: {
      middlewareMode: true,
      proxy: {
        '/api': { ...proxyOptions, target: `http://127.0.0.1:${address.port}` },
      },
    },
  });
  context.after(() => vite.close());
  const web = createHttpServer(vite.middlewares).listen(0, '127.0.0.1');
  await once(web, 'listening');
  context.after(
    () =>
      new Promise<void>((resolve, reject) => {
        web.close((error) => (error ? reject(error) : resolve()));
      }),
  );
  const viteAddress = web.address();
  assert.ok(viteAddress && typeof viteAddress !== 'string');
  const origin = `http://127.0.0.1:${viteAddress.port}`;
  const initial = await fetch(`${origin}/api/me`, { headers: { origin } });
  assert.equal(initial.status, 200);
  const cookie = initial.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie);

  const response = await fetch(`${origin}/api/rsvp`, {
    method: 'PUT',
    headers: { origin, cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Pessoa Teste', attending: true, adcMember: true }),
  });
  assert.equal(response.status, 200);
  const rejected = await fetch(`${origin}/api/rsvp`, {
    method: 'PUT',
    headers: { origin: 'https://other.example', cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Pessoa Teste', attending: true, adcMember: true }),
  });
  assert.equal(rejected.status, 403);
});
