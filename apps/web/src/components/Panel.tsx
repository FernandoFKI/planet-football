import type { ReactNode } from 'react';
import { CloseIcon } from './icons';

interface PanelProps {
  kicker?: ReactNode;
  title?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  /** Nome do painel para leitores de tela, quando o título não é texto. */
  label?: string;
  children: ReactNode;
}

/**
 * Cartão lateral sobre o globo. No celular vira uma folha que sobe de baixo,
 * com a alça indicando que ela rola.
 */
export function Panel({
  kicker,
  title,
  onClose,
  closeLabel = 'Fechar',
  label,
  children,
}: PanelProps) {
  return (
    <aside
      className="pointer-events-auto absolute inset-x-2 focus:outline-none bottom-2 max-h-[64vh] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-card shadow-panel sm:inset-x-auto sm:bottom-5 sm:right-5 sm:top-[5.5rem] sm:max-h-none sm:w-[25.5rem]"
      id="conteudo"
      tabIndex={-1}
      aria-label={label ?? (typeof title === 'string' ? title : undefined)}
      // o cabeçalho fixo não cobre o item focado ao navegar com Tab
      style={{ scrollPaddingTop: '7.5rem' }}
    >
      <div className="sticky top-0 z-10 bg-card/95 px-5 pb-3 pt-3 backdrop-blur-sm sm:px-6 sm:pt-5">
        <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-line sm:hidden" aria-hidden />
        {(kicker || onClose) && (
          <div className="flex min-h-8 items-center justify-between gap-4">
            <div className="min-w-0 truncate text-[13px] text-muted">{kicker}</div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="-mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink"
                aria-label={closeLabel}
              >
                <CloseIcon />
              </button>
            )}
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
