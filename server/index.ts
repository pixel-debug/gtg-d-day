import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { createStore } from './store.ts';

try {
  const config = readConfig();
  const store = await createStore(config);
  const server = createApp(store, config).listen(config.port, config.host, () => {
    console.info(`GTG na brasa: http://${config.host}:${config.port}`);
  });
  server.on('error', () => {
    console.error('Não foi possível iniciar o servidor HTTP. Confira host e porta.');
    void store.close().finally(() => {
      process.exitCode = 1;
    });
  });
  function shutdown() {
    server.close(() => {
      void store.close().catch(() => {
        console.error('Falha ao encerrar conexões do banco.');
        process.exitCode = 1;
      });
    });
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch {
  console.error(
    'Falha ao iniciar. Confira DATABASE_URL, CPF_ENCRYPTION_KEY e a conexão com Postgres. Nenhum dado foi salvo.',
  );
  process.exitCode = 1;
}
