import http from 'node:http';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { warmPool } from './lib/prisma';
import { runShutdownHooks } from './lib/shutdown';
import { closeSockets, initSockets } from './sockets/io';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const app = createApp();
const server = http.createServer(app);

// Socket.io shares the HTTP server (path /socket). Top-level await: listen only once Redis (if any) is ready.
await initSockets(server);
server.listen(env.PORT, () => {
  logger.info(
    `API listening on http://localhost:${env.PORT}/api/v1 (${env.NODE_ENV}), sockets on /socket`,
  );
  // Open the database connections now, not on the first visitors' requests.
  void warmPool();
});

let shuttingDown = false;

async function shutdown(reason: string, exitCode = 0): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${reason} received, shutting down gracefully`);

  const force = setTimeout(() => {
    logger.error('Shutdown timed out, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  force.unref();

  // Stop accepting new connections; let in-flight requests finish. WebSockets would keep the server open.
  await closeSockets();
  const closed = new Promise<void>((resolve) => server.close(() => resolve()));
  server.closeIdleConnections();
  await closed;

  await runShutdownHooks((msg, err) => (err ? logger.error({ err }, msg) : logger.info(msg)));
  logger.info('Shutdown complete');
  process.exit(exitCode);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (err) => {
  logger.fatal({ err }, 'Unhandled promise rejection');
  void shutdown('unhandledRejection', 1);
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  void shutdown('uncaughtException', 1);
});
