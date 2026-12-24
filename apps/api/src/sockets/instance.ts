import type { ClientToServerEvents, ServerToClientEvents } from '@scanzaa/shared';
import type { Server } from 'socket.io';

/** Per-socket state set by the auth middleware and the join handlers. */
export type SocketData = {
  /** From the access-token cookie; undefined for customers. */
  auth?: { userId: string; platformRole: string | null; site?: string | null; expiresAt: number };
  joins: number;
};

export type ScanzaaServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

// Kept in its own module so events.ts can emit without importing the socket handlers (no import cycle).
let io: ScanzaaServer | null = null;

export const setIo = (server: ScanzaaServer | null) => {
  io = server;
};

/** null until initSockets() runs (tests and scripts that only use the Express app emit nothing). */
export const getIo = () => io;
