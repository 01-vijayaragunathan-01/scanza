'use client';

import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  SOCKET_PATH,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SocketAck,
} from '@scanzaa/shared';
import { publicEnv } from './env';
import { refreshSession } from './api';

export type ScanzaaSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type JoinEvent = 'join:restaurant' | 'join:session' | 'join:menu';
type JoinPayload<E extends JoinEvent> = Parameters<ClientToServerEvents[E]>[0];

let socket: ScanzaaSocket | null = null;
/** Rooms this tab wants to be in; replayed on every (re)connect, because rooms don't survive a reconnect. */
const joins = new Map<string, { event: JoinEvent; payload: object }>();
const AUTH_CODES = new Set(['UNAUTHORIZED', 'TOKEN_EXPIRED']);

const keyOf = (event: JoinEvent, payload: object) => `${event}:${JSON.stringify(payload)}`;

function emitJoin(s: ScanzaaSocket, event: JoinEvent, payload: object): Promise<SocketAck> {
  return new Promise((resolve) => {
    // The three join events share one (payload, ack) shape; the cast keeps the generic emit simple.
    (s.emit as (e: string, p: object, ack: (r: SocketAck) => void) => void)(
      event,
      payload,
      resolve,
    );
  });
}

/** Refresh the cookies, then reconnect so the handshake carries the new access token. */
async function reauthenticate(s: ScanzaaSocket) {
  const ok = await refreshSession();
  if (!ok) return false;
  s.disconnect();
  s.connect();
  return true;
}

/**
 * The tab's one Socket.io connection (lazy, browser-only). Auth is the httpOnly cookie sent with the
 * handshake. Handles the server's `auth:expired` (refresh → reconnect → re-join).
 */
export function getSocket(): ScanzaaSocket {
  if (socket) return socket;
  const s: ScanzaaSocket = io(publicEnv.socketUrl, {
    path: SOCKET_PATH,
    withCredentials: true,
    autoConnect: false,
    transports: ['websocket', 'polling'],
  });

  s.on('connect', () => {
    for (const { event, payload } of joins.values()) void emitJoin(s, event, payload);
  });

  let expired = false;
  s.on('auth:expired', () => {
    expired = true;
  });
  s.on('disconnect', (reason) => {
    // A server-side disconnect is not retried by socket.io itself.
    if (reason === 'io server disconnect') {
      if (expired) {
        expired = false;
        void reauthenticate(s).then((ok) => {
          if (!ok) s.connect(); // still serve public rooms as a guest
        });
      } else if (joins.size > 0) {
        s.connect();
      }
    }
  });

  socket = s;
  return s;
}

/**
 * Join a room (and keep it joined across reconnects). A staff join refused for auth refreshes the
 * session once and retries. Returns the server's ack.
 */
export async function joinRoom<E extends JoinEvent>(
  event: E,
  payload: JoinPayload<E>,
): Promise<SocketAck> {
  const s = getSocket();
  const connected = () =>
    s.connected
      ? Promise.resolve()
      : new Promise<void>((resolve) => s.once('connect', () => resolve()));
  if (!s.connected) {
    const wait = connected();
    s.connect(); // no-op while a connect is already in flight
    await wait;
  }
  let ack = await emitJoin(s, event, payload);
  if (!ack.ok && AUTH_CODES.has(ack.error.code)) {
    const wait = new Promise<void>((resolve) => s.once('connect', () => resolve()));
    if (await reauthenticate(s)) {
      await wait;
      ack = await emitJoin(s, event, payload);
    }
  }
  // Remember only rooms we got into, so reconnects replay them (and never retry a refused join forever).
  if (ack.ok) joins.set(keyOf(event, payload), { event, payload });
  return ack;
}

/** Stop wanting a room. Restaurant rooms are left on the server; session/menu rooms end with the connection. */
export function leaveRoom<E extends JoinEvent>(event: E, payload: JoinPayload<E>) {
  joins.delete(keyOf(event, payload));
  const s = socket;
  if (!s?.connected) return;
  if (event === 'join:restaurant') {
    s.emit('leave:restaurant', payload as { restaurantId: string }, () => undefined);
  }
}

/** Close the connection and forget all rooms (logout). */
export function disconnectSocket() {
  joins.clear();
  socket?.disconnect();
}

/** Subscribe to a server event for the component's lifetime; the latest handler is always called. */
export function useSocketEvent<E extends keyof ServerToClientEvents>(
  event: E,
  handler: ServerToClientEvents[E],
) {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    const s = getSocket();
    const listener = ((...args: unknown[]) =>
      (ref.current as (...a: unknown[]) => void)(...args)) as ServerToClientEvents[E];
    // socket.io's typed on/off overloads don't accept a generic event key; the listener type is exact.
    (s.on as (e: E, l: ServerToClientEvents[E]) => void)(event, listener);
    return () => {
      (s.off as (e: E, l: ServerToClientEvents[E]) => void)(event, listener);
    };
  }, [event]);
}

/** Join a room while the component is mounted (pass null to skip). */
export function useSocketRoom<E extends JoinEvent>(event: E, payload: JoinPayload<E> | null) {
  const key = payload ? JSON.stringify(payload) : null;
  useEffect(() => {
    if (!key) return;
    const p = JSON.parse(key) as JoinPayload<E>;
    void joinRoom(event, p);
    return () => leaveRoom(event, p);
  }, [event, key]);
}

/**
 * Keep the tab's socket connected while the component is mounted and report whether it is. For screens that
 * only listen to rooms the server joins at handshake (super admins are put in platform:admins automatically).
 */
export function useSocketConnected(enabled = true): boolean {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const s = getSocket();
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    setConnected(s.connected);
    if (!s.connected) s.connect();
    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
    };
  }, [enabled]);
  return connected;
}
