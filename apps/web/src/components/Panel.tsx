import type { ReactNode } from 'react';
import { useDisplayIfAny } from '../app/display';
import { CloseIcon } from './icons';

interface PanelProps {
  kicker?: ReactNode;
  title?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  /** Nome do painel para leitores de tela, quando o título não é texto. */
  label?: string;
  /** Botões extras no cabeçalho, antes do fechar (ex.: compartilhar no celular). */
  actions?: ReactNode;
  children: ReactNode;
}

/**
 * Cartão lateral sobre o globo. No celular vira uma folha que sobe de baixo,
 * com a alça indicando que ela rola, acima da barra de seções. Sem o globo
 * (modo leve), a folha ocupa a tela toda entre a barra do topo e a de baixo.
 */
export function Panel({
  kicker,
  title,
  onClose,
  closeLabel = 'Fechar',
  label,
  actions,
  children,
}: PanelProps) {
  const lite = useDisplayIfAny()?.lite ?? false;
  return (
    <aside
      className={`pointer-events-auto absolute inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-card shadow-panel focus:outline-none sm:inset-x-auto sm:bottom-5 sm:right-5 sm:top-[5.5rem] sm:max-h-none sm:w-[25.5rem] ${
        lite ? 'top-[4.5rem]' : 'max-h-[60vh]'
      }`}
      id="conteudo"
      tabIndex={-1}
      aria-label={label ?? (typeof title === 'string' ? title : undefined)}
      // o cabeçalho fixo não cobre o item focado ao navegar com Tab
      style={{ scrollPaddingTop: '7.5rem' }}
    >
      <div className="sticky top-0 z-10 bg-card/95 px-5 pb-3 pt-3 backdrop-blur-sm sm:px-6 sm:pt-5">
        {!lite && (
          <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-line sm:hidden" aria-hidden />
        )}
        {(kicker || onClose) && (
          <div className="flex min-h-8 items-center justify-between gap-4">
            <div className="min-w-0 truncate text-[13px] text-muted">{kicker}</div>
            <div className="-mr-2 flex shrink-0 items-center">
              {actions}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin sm:h-8 sm:w-8"
                  aria-label={closeLabel}
                >
                  <CloseIcon />
                </button>
              )}
            </div>
          </div>
        )}
        {title && (
          <h2 className="mt-1 break-words text-[26px] font-semibold leading-tight tracking-[-0.01em] text-ink wdth-semi [text-wrap:balance]">
            {title}
          </h2>
        )}
      </div>
      <div className="px-5 pb-6 sm:px-6">{children}</div>
    </aside>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 mt-7 flex items-baseline justify-between gap-3 first:mt-1">
      <h3 className="text-[15px] font-semibold text-ink">{children}</h3>
      {aside && <span className="text-[13px] text-muted">{aside}</span>}
    </div>
  );
}
