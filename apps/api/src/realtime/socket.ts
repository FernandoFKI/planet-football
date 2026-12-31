import type { IncomingHttpHeaders, Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { LIVE_ROOM, type ClientToServerEvents, type ServerToClientEvents } from '@pf/shared';

export type LiveEmitter = <E extends keyof ServerToClientEvents>(
  rooms: string[],
  event: E,
  payload: Parameters<ServerToClientEvents[E]>[0],
) => void;

const ALLOWED_ROOM = /^(live|match:\d{1,10})$/;
/**
 * O site usa no máximo `live` e uma partida; o teto impede que um cliente entre
 * em milhares de salas inventadas e encha a memória do servidor.
 */
const MAX_ROOMS_PER_SOCKET = 8;

/**
 * IP do visitante pela mesma regra do Express com `trust proxy` = número de
 * proxies: conta `hops` endereços a partir do fim (o socket e os da direita do
 * X-Forwarded-For). O que o cliente forjou fica à esquerda e não é lido.
 */
export function clientIp(
  req: { headers: IncomingHttpHeaders; socket: { remoteAddress?: string } },
  hops: number,
): string {
  const header = req.headers['x-forwarded-for'];
  const forwarded = (Array.isArray(header) ? header.join(',') : (header ?? ''))
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const chain = [req.socket.remoteAddress ?? '', ...forwarded.reverse()];
  return chain[Math.min(hops, chain.length - 1)];
}

export interface RealtimeOptions {
  /** Conexões simultâneas por IP (abas abertas, celulares na mesma rede). */
  maxPerIp?: number;
  /** Proxies confiáveis na frente da API (o mesmo TRUST_PROXY do Express). */
  trustProxy?: number;
}

/** Socket.IO com salas `live` e `match:{id}` (ARCHITECTURE.md §11). */
export function createRealtime(
  http: HttpServer,
  corsOrigin: string,
  { maxPerIp = 20, trustProxy = 1 }: RealtimeOptions = {},
) {
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
    cors: { origin: corsOrigin },
    // o cliente só manda nomes de sala: 16 KB por mensagem bastam (padrão: 1 MB)
    maxHttpBufferSize: 16_000,
  });

  // teto de conexões por IP: um script não abre centenas e enche a memória
  const perIp = new Map<string, number>();
  io.use((socket, next) => {
    const ip = clientIp(socket.request, trustProxy);
    const open = perIp.get(ip) ?? 0;
    if (open >= maxPerIp) {
      next(new Error('Conexões demais deste endereço.'));
      return;
    }
    perIp.set(ip, open + 1);
    socket.once('disconnect', () => {
      const left = (perIp.get(ip) ?? 1) - 1;
      if (left > 0) perIp.set(ip, left);
      else perIp.delete(ip);
    });
    next();
  });

  io.on('connection', (socket) => {
    socket.on('join', (room) => {
      if (typeof room !== 'string' || !ALLOWED_ROOM.test(room)) return;
      // socket.rooms inclui a sala própria do socket (o id)
      if (socket.rooms.size > MAX_ROOMS_PER_SOCKET) return;
      socket.join(room);
    });
    socket.on('leave', (room) => {
      if (typeof room === 'string') socket.leave(room);
    });
  });

  const emit: LiveEmitter = (rooms, event, payload) => {
    // Emitir para várias salas de uma vez evita mensagens duplicadas a quem está nas duas.
    (io.to(rooms) as unknown as { emit: (e: string, p: unknown) => void }).emit(event, payload);
  };

  return { io, emit, LIVE_ROOM, connectionsByIp: () => new Map(perIp) };
}
