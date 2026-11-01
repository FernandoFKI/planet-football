import { useEffect, useRef, useState } from 'react';
import { ApiRequestError } from '../services/api';

export type ApiState<T> =
  | { status: 'idle'; data: null; error: null }
  | { status: 'loading'; data: T | null; error: null }
  | { status: 'success'; data: T; error: null }
  | { status: 'error'; data: null; error: ApiRequestError };

/** Evento que pede para refazer as buscas que falharam (botão "Tentar de novo"). */
export const RETRY_EVENT = 'pf:retry';
export const retryFailedRequests = () => window.dispatchEvent(new Event(RETRY_EVENT));

/**
 * Últimas respostas por chave. Ao voltar para uma tela já vista, os dados
 * aparecem na hora e são atualizados em segundo plano (sem piscar o carregando).
 */
const recent = new Map<string, unknown>();
const MAX_RECENT = 200;
function remember(key: string, data: unknown) {
  recent.delete(key);
  recent.set(key, data);
  if (recent.size > MAX_RECENT) recent.delete(recent.keys().next().value!);
}

/**
 * Busca dados quando `key` muda e cancela a requisição anterior.
 * `key` nulo = nada a buscar.
 */
export function useApi<T>(
  key: string | null,
  fetcher: (signal: AbortSignal) => Promise<T>,
): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({ status: 'idle', data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const failed = useRef(false);
  failed.current = state.status === 'error';

  useEffect(() => {
    const onRetry = () => failed.current && setAttempt((n) => n + 1);
    window.addEventListener(RETRY_EVENT, onRetry);
    return () => window.removeEventListener(RETRY_EVENT, onRetry);
  }, []);

  useEffect(() => {
    if (key === null) {
      setState({ status: 'idle', data: null, error: null });
      return;
    }
    const controller = new AbortController();
    const cached = recent.has(key) ? (recent.get(key) as T) : null;
    setState((prev) => ({ status: 'loading', data: cached ?? prev.data, error: null }));
    fetcher(controller.signal)
      .then((data) => {
        remember(key, data);
        setState({ status: 'success', data, error: null });
      })
      .catch((e: Error) => {
        if (e.name === 'AbortError') return;
        const error =
          e instanceof ApiRequestError ? e : new ApiRequestError(0, 'UNKNOWN', e.message);
        setState({ status: 'error', data: null, error });
      });
    return () => controller.abort();
    // O fetcher é recriado a cada render; a chave é o que identifica a busca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  return state;
}
