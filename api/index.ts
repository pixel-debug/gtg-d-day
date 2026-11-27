import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express } from 'express';
import { createApp } from '../server/app.ts';
import { readConfig } from '../server/config.ts';
import { createStore } from '../server/store.ts';

let application: Promise<Express> | undefined;

function getApplication(): Promise<Express> {
  application ??= (async () => {
    const config = readConfig();
    const store = await createStore(config);
    return createApp(store, { ...config, serverless: true });
  })().catch((error: unknown) => {
    application = undefined;
    throw error;
  });
  return application;
}

export default async function handler(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  try {
    const app = await getApplication();
    app(request, response);
  } catch {
    console.error(
      'Falha ao inicializar API. Verifique configuração e conectividade do banco. Detalhes sensíveis omitidos.',
    );
    response.statusCode = 503;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Retry-After', '10');
    response.end(
      JSON.stringify({ error: 'A brasa está aquecendo. Tente novamente em instantes.' }),
    );
  }
}
