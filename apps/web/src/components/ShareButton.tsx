import { useEffect, useState } from 'react';
import { ShareIcon } from './icons';

/**
 * Compartilha pelo menu do sistema (celular) ou copia o link (computador).
 * Se nenhum dos dois estiver disponível, mostra o link para copiar à mão.
 */
export function ShareButton({ title, text, url }: { title: string; text: string; url?: string }) {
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
