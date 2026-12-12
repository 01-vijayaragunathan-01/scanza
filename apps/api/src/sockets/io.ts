import type http from 'node:http';
import { SOCKET_PATH } from '@scanzaa/shared';
import { createAdapter } from '@socket.io/redis-adapter';
import jwt from 'jsonwebtoken';
import { createClient } from 'redis';
import { Server } from 'socket.io';
import { ACCESS_COOKIE } from '../config/auth';
import { env, isProd } from '../config/env';
import { logger } from '../lib/logger';
import { onShutdown } from '../lib/shutdown';
import { verifyAccessToken } from '../lib/tokens';
import { isAllowedOrigin } from '../middlewares/cors';
import { registerHandlers } from './handlers';
import { getIo, setIo, type ScanzaaServer } from './instance';

function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name)
      return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}

/**
 * Socket.io on the API's HTTP server (path /socket, same CORS as REST).
 * Staff are identified from the access-token cookie at the handshake; customers connect anonymously and
 * may only join session/menu rooms. With REDIS_URL set, the Redis adapter fans events out across instances.
 */
export async function initSockets(server: http.Server): Promise<ScanzaaServer> {
  const io: ScanzaaServer = new Server(server, {
    path: SOCKET_PATH,
    cors: {
      origin: (origin, cb) => cb(null, !origin || isAllowedOrigin(origin)),
      credentials: true,
    },
    serveClient: false,
    maxHttpBufferSize: 10_000, // clients only send small join payloads
  });

  if (env.REDIS_URL) {
    const pub = createClient({ url: env.REDIS_URL });
    const sub = pub.duplicate();
    pub.on('error', (err: unknown) => logger.error({ err }, 'Redis (pub) error'));
    sub.on('error', (err: unknown) => logger.error({ err }, 'Redis (sub) error'));
    await Promise.all([pub.connect(), sub.connect()]);
    io.adapter(createAdapter(pub, sub));
    onShutdown('redis', () => Promise.all([pub.close(), sub.close()]));
    logger.info('Socket.io: Redis adapter enabled');
  } else if (isProd) {
    logger.warn('REDIS_URL is not set: realtime events only reach clients of this API instance');
  }

  io.use((socket, next) => {
    socket.data.joins = 0;
    const token = readCookie(socket.handshake.headers.cookie, ACCESS_COOKIE);
    if (token) {
      try {
        const auth = verifyAccessToken(token);
        const { exp } = jwt.decode(token) as { exp: number };
        socket.data.auth = { ...auth, expiresAt: exp * 1000 };
      } catch {
        // Expired/invalid cookie: connect as a guest; staff joins are refused until the client refreshes.
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    registerHandlers(socket);
    const auth = socket.data.auth;
    if (auth) {
      // Rooms were granted for this token only: when it expires, tell the client to refresh and reconnect.
      const timer = setTimeout(
        () => {
          socket.emit('auth:expired');
          socket.disconnect(true);
        },
        Math.max(0, auth.expiresAt - Date.now()),
      );
      socket.on('disconnect', () => clearTimeout(timer));
    }
  });

  setIo(io);
  return io;
}

/** Disconnects every client (shutdown), so server.close() isn't held open by WebSockets. */
export async function closeSockets(): Promise<void> {
  const io = getIo();
  if (!io) return;
  io.disconnectSockets(true);
  setIo(null);
}
