import { retryFailedRequests } from '../hooks/useApi';
import type { ReactNode } from 'react';
import type { ApiRequestError } from '../services/api';

/** Esqueleto de linhas enquanto carrega (melhor que um spinner solto). */
export function Loading({ label = 'Carregando', rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div role="status" className="space-y-3 py-2">
      <span className="sr-only">{label}…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3" aria-hidden>
          <span className="h-7 w-7 animate-pulse rounded-full bg-wash" />
          <span
            className="h-3 flex-1 animate-pulse rounded bg-wash"
            style={{ maxWidth: `${80 - i * 15}%` }}
          />
        </div>
      ))}
    </div>
  );
}

export function ErrorBox({ error }: { error: ApiRequestError }) {
  const offline = error.code === 'OFFLINE';
  const notFound = error.status === 404;
  return (
    <div className="rounded-xl bg-pin-soft px-4 py-3 text-sm text-[#8E2A1B]" role="alert">
      <p className="font-semibold">
        {offline ? 'Não foi possível falar com o servidor.' : error.message}
      </p>
      <p className="mt-1 leading-relaxed">
        {offline
          ? 'Confira sua conexão. Se o site acabou de acordar, ele pode levar até um minuto.'
          : notFound
            ? 'O endereço pode estar desatualizado. Volte e escolha de novo.'
            : 'Tente de novo em instantes.'}
      </p>
      {!notFound && (
        <button
          type="button"
          onClick={retryFailedRequests}
          className="mt-2.5 rounded-lg bg-card px-3 py-1.5 text-[13.5px] font-semibold text-ink shadow-sm hover:bg-white"
        >
          Tentar de novo
        </button>
      )}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl bg-wash px-4 py-3 text-sm leading-relaxed text-muted">{children}</p>
  );
}
