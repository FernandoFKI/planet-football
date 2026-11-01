import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@pf/shared';

type LiveSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: LiveSocket | null = null;
const rooms = new Map<string, number>();

/** Conexão única com o servidor (passa pelo proxy do Vite em /socket.io). */
export function getSocket(): LiveSocket {
  if (!socket) {
    socket = io({ transports: ['websocket', 'polling'] });
    // Ao reconectar, entra de novo nas salas que estavam abertas.
    socket.on('connect', () => {
      for (const room of rooms.keys()) socket!.emit('join', room);
    });
  }
  return socket;
}

/** Entra numa sala contando referências (vários componentes podem usar a mesma). */
export function joinRoom(room: string) {
  const s = getSocket();
  const n = rooms.get(room) ?? 0;
  rooms.set(room, n + 1);
  if (n === 0 && s.connected) s.emit('join', room);
  return () => {
    const left = (rooms.get(room) ?? 1) - 1;
    if (left <= 0) {
      rooms.delete(room);
      s.emit('leave', room);
    } else rooms.set(room, left);
  };
}
