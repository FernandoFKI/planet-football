import { useEffect, useState } from 'react';
import { ShareIcon } from './icons';

/**
 * Compartilha pelo menu do sistema (celular) ou copia o link (computador).
 * Se nenhum dos dois estiver disponível, mostra o link para copiar à mão.
 */
export function ShareButton({
  title,
  text,
  url,
  compact = false,
}: {
  title: string;
  text: string;
  url?: string;
  /** Só o ícone (cabeçalho do painel no celular); o aviso aparece ao lado. */
  compact?: boolean;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  // lido na hora do clique (e nunca na renderização no servidor dos testes)
  const currentLink = () => url ?? window.location.href;

  useEffect(() => {
    if (state !== 'copied') return;
    const t = window.setTimeout(() => setState('idle'), 2200);
    return () => window.clearTimeout(t);
  }, [state]);

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title, text, url: currentLink() });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${currentLink()}`);
      setState('copied');
    } catch (e) {
      // cancelar o menu do sistema não é erro
      if ((e as Error).name !== 'AbortError') setState('manual');
    }
  };

  if (compact) {
    return (
      <span className="relative flex items-center">
        <button
          type="button"
          onClick={share}
          aria-label="Compartilhar"
          className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin"
        >
          <ShareIcon width={18} height={18} />
        </button>
        <span
          role="status"
          className={`absolute right-full mr-1 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[12.5px] text-card ${state === 'idle' ? 'sr-only' : ''}`}
        >
          {state === 'copied'
            ? 'Link copiado'
            : state === 'manual'
              ? 'Copie o link da barra de endereço'
              : ''}
        </span>
      </span>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={share}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-[13.5px] font-medium text-ink transition-colors hover:border-ink/30"
      >
        <ShareIcon width={15} height={15} />
        {state === 'copied' ? 'Link copiado' : 'Compartilhar'}
      </button>
      {state === 'manual' && (
        <input
          readOnly
          value={currentLink()}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Link da partida"
          className="w-full rounded-lg bg-wash px-2 py-1 text-center text-[12.5px] text-muted"
        />
      )}
    </div>
  );
}
