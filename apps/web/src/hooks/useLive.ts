import { useEffect, useRef, useState } from 'react';
import type { ServerToClientEvents } from '@pf/shared';
import { getSocket, joinRoom } from '../services/socket';

type Handlers = { [E in keyof ServerToClientEvents]?: ServerToClientEvents[E] };

/** Entra na sala e escuta os eventos enquanto o componente estiver na tela. */
export function useLiveRoom(room: string | null, handlers: Handlers) {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    if (!room) return;
    const socket = getSocket();
    const leave = joinRoom(room);
    const names = Object.keys(ref.current) as (keyof ServerToClientEvents)[];
    const bound = names.map((name) => {
      const fn = (payload: never) =>
        (ref.current[name] as ((p: never) => void) | undefined)?.(payload);
      socket.on(name, fn as never);
      return [name, fn] as const;
    });
    return () => {
      for (const [name, fn] of bound) socket.off(name, fn as never);
      leave();
    };
  }, [room]);
}

/**
 * Contador que sobe a cada aviso do servidor para a partida.
 * Usado como parte da chave do useApi: muda a versão → busca de novo.
 */
export function useLiveVersion(room: string | null, events: (keyof ServerToClientEvents)[]) {
  const [version, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);
  const handlers: Handlers = {};
  for (const e of events) (handlers as Record<string, () => void>)[e] = bump;
  useLiveRoom(room, handlers);
  return version;
}
