import express, { type ErrorRequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { isIP } from 'node:net';
import { resolve } from 'node:path';
import type { ServerConfig } from './config.ts';
import { DuplicateRsvpError, InputError, publicRsvp, saveRsvp, type RsvpStore } from './rsvp.ts';

export function createApp(
  store: RsvpStore,
  config: Pick<ServerConfig, 'production' | 'serverless' | 'encryptionKey'>,
) {
  const app = express();
  app.disable('x-powered-by');
  if (config.serverless) app.set('trust proxy', 1);
  app.use('/api', (_request, response, next) => {
    response.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: 60,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Uma pausa na brasa. Tente novamente em um minuto.' },
    }),
  );
  app.all(['/api/cpf', '/api/cpfs'], (request, response) => {
    const ip = request.ip;
    console.warn(
      JSON.stringify({
        event: 'cpf_route_probe',
        timestamp: new Date().toISOString(),
        path: request.path,
        ip: ip && isIP(ip) ? ip : null,
      }),
    );
    response.status(404).json({ error: 'Vem não, cara pálida...' });
  });
  app.use('/api', (request, response, next) => {
    const origin = request.get('origin');
    if (
      request.get('sec-fetch-site') === 'cross-site' ||
      (origin && (!URL.canParse(origin) || new URL(origin).host !== request.get('host')))
    ) {
      response.status(403).json({ error: 'Acesse o formulário pelo endereço do evento.' });
      return;
    }
    next();
  });
  app.use('/api', express.json({ limit: '4kb' }));
  app.get('/api/health', (_request, response) => response.json({ status: 'ok', database: 'pg' }));

  const cookieName = config.production ? '__Host-gtg_rsvp' : 'gtg_rsvp';
  app.use('/api', (request, response, next) => {
    const cookie = request.headers.cookie
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${cookieName}=`))
      ?.slice(cookieName.length + 1);
    let token = cookie && /^[a-f0-9]{64}$/.test(cookie) ? cookie : undefined;
    if (!token) {
      // A successful GET must establish the cookie before writes, avoiding uneditable orphan records.
      if (request.method !== 'GET') {
        response
          .status(428)
          .json({ error: 'Recarregue a página e habilite cookies para responder.' });
        return;
      }
      token = randomBytes(32).toString('hex');
      response.cookie(cookieName, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.production,
        path: '/',
        maxAge: 30 * 24 * 60 * 60 * 1000,
      });
    }
    response.locals.participantId = createHash('sha256').update(token).digest('hex');
    next();
  });

  app.get('/api/me', async (_request, response) => {
    const record = await store.get(response.locals.participantId);
    response.json({
      rsvp: record ? publicRsvp(record, config.encryptionKey, response.locals.participantId) : null,
    });
  });
  app.put('/api/rsvp', async (request, response) => {
    if (!request.is('application/json')) {
      response.status(415).json({ error: 'Envie os dados como JSON.' });
      return;
    }
    response.json(
      await saveRsvp(store, config.encryptionKey, response.locals.participantId, request.body),
    );
  });
  app.use('/api', (_request, response) =>
    response.status(404).json({ error: 'Rota não encontrada.' }),
  );

  const indexFile = resolve('dist', 'index.html');
  if (!config.serverless && existsSync(indexFile)) {
    app.use(express.static(resolve('dist')));
    app.get('/{*path}', (_request, response) => response.sendFile(indexFile));
  }
  const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    if (error instanceof DuplicateRsvpError) {
      response.status(409).json({
        error: 'Já existe uma resposta com esse nome ou telefone.',
      });
    } else if (error instanceof InputError) {
      response.status(422).json({ error: error.message });
    } else if (
      typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      error.type === 'entity.parse.failed'
    ) {
      response.status(400).json({ error: 'JSON inválido.' });
    } else if (
      typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      error.type === 'entity.too.large'
    ) {
      response.status(413).json({ error: 'Resposta acima do tamanho permitido.' });
    } else {
      // Driver and parser messages may contain submitted data or connection credentials.
      console.error('Falha interna na API de presença. Conteúdo da requisição omitido.');
      response
        .status(500)
        .json({ error: 'Não foi possível processar sua resposta. Tente novamente.' });
    }
  };
  app.use(errorHandler);
  return app;
}
