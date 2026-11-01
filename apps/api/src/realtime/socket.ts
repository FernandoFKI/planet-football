import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { LIVE_ROOM, type ClientToServerEvents, type ServerToClientEvents } from '@pf/shared';

export type LiveEmitter = <E extends keyof ServerToClientEvents>(
  rooms: string[],
  event: E,
  payload: Parameters<ServerToClientEvents[E]>[0],
) => void;

const ALLOWED_ROOM = /^(live|match:\d{1,10})$/;

/** Socket.IO com salas `live` e `match:{id}` (ARCHITECTURE.md §11). */
export function createRealtime(http: HttpServer, corsOrigin: string) {
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
    cors: { origin: corsOrigin },
  });

  io.on('connection', (socket) => {
    socket.on('join', (room) => {
      if (typeof room === 'string' && ALLOWED_ROOM.test(room)) socket.join(room);
    });
    socket.on('leave', (room) => {
      if (typeof room === 'string') socket.leave(room);
    });
  });

  const emit: LiveEmitter = (rooms, event, payload) => {
    // Emitir para várias salas de uma vez evita mensagens duplicadas a quem está nas duas.
    (io.to(rooms) as unknown as { emit: (e: string, p: unknown) => void }).emit(event, payload);
  };

  return { io, emit, LIVE_ROOM };
}
