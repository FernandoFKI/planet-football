import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BackIcon, Mark, OptionsIcon } from '../../components/icons';
import { ThemePicker } from '../../components/ThemePicker';
import { TopNav } from '../../components/TopNav';
import { formatCoords } from '../../utils/format';

export interface Crumb {
  label: string;
  to?: string;
}

interface ExploreOverlayProps {
  /** Trilha depois de "Planeta"; o último item é a página atual. */
  crumbs: Crumb[];
  /** Nome do lugar em foco (ou sob o mouse), como legenda de mapa. */
  title: string | null;
  /** [lng, lat] do lugar, para a coordenada da legenda. */
  coords?: [number, number] | null;
  hint: string | null;
  back: { label: string; onClick: () => void } | null;
  showHelp: boolean;
  /** Com painel aberto, a legenda some no celular para não brigar com ele. */
  hasPanel: boolean;
  onLite?: (() => void) | null;
  /** Botão para pausar/retomar o giro do planeta. */
  spin?: { on: boolean; toggle: () => void } | null;
  /** Lugar escolhido, para leitores de tela (o título também muda no hover). */
  announce?: string | null;
  /** Conteúdo do canto inferior quando não há legenda (ex.: clubes seguidos). */
  idle?: ReactNode;
  children?: ReactNode;
}

export function ExploreOverlay({
  crumbs,
  title,
  coords,
  hint,
  back,
  showHelp,
  hasPanel,
  onLite,
  idle,
  announce,
  spin,
  children,
}: ExploreOverlayProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[100]">
      {/* no celular, o rodapé fica acima da barra de seções (BottomNav) */}
      <div className="flex h-full flex-col justify-between p-3 pb-[calc(4.75rem+env(safe-area-inset-bottom))] sm:p-6">
        {/* celular: uma linha só (marca, navegação, opções); computador: marca e trilha à esquerda */}
        <header className="relative flex items-center gap-2 sm:items-start sm:justify-between sm:gap-3">
          <div className="flex shrink-0 flex-col gap-1.5 sm:pl-1 sm:pt-1">
            <Link
              to="/"
              className="pointer-events-auto flex h-11 w-11 items-center justify-center gap-2 self-start rounded-xl max-[359px]:sr-only border border-line bg-card/90 shadow-lift backdrop-blur focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin sm:h-auto sm:w-auto sm:border-0 sm:bg-transparent sm:shadow-none sm:backdrop-blur-none"
            >
              <Mark />
              <h1 className="sr-only text-[17px] font-bold tracking-[-0.01em] text-ink wdth-semi sm:not-sr-only">
                Planet Football
              </h1>
            </Link>
            {crumbs.length > 0 && (
              <nav aria-label="Você está em" className="hidden text-[13.5px] sm:block">
                <ol className="flex flex-wrap items-center gap-1.5">
                  <li>
                    <Link to="/" className="pointer-events-auto text-muted hover:text-ink">
                      Planeta
                    </Link>
                  </li>
                  {crumbs.map((c, i) => (
                    <li key={`${c.label}-${i}`} className="flex items-center gap-1.5">
                      <span aria-hidden className="text-faint">
                        /
                      </span>
                      {c.to && i < crumbs.length - 1 ? (
                        <Link to={c.to} className="pointer-events-auto text-muted hover:text-ink">
                          {c.label}
                        </Link>
                      ) : (
                        <span className="font-medium text-ink" aria-current="page">
                          {c.label}
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </nav>
            )}
          </div>
          <TopNav />
          {showHelp && (
            <MobileOptions
              hint="Arraste para girar e toque num país."
              onLite={onLite}
              spin={spin}
            />
          )}
        </header>

        <footer
          className={`flex flex-col gap-4 pl-1 sm:flex-row sm:items-end sm:justify-between ${hasPanel ? 'hidden sm:flex' : ''}`}
        >
          <div className="flex min-h-[4.5rem] flex-col items-start sm:max-w-[calc(100%-28rem)]">
            {/* anuncia só o lugar escolhido, não cada país que o mouse atravessa */}
            <p className="sr-only" aria-live="polite">
              {announce}
            </p>
            {!title && !hint && !back && idle}
            {(title || hint) && (
              <div className="inline-block rounded-2xl border border-card/60 bg-card/85 px-4 py-3 shadow-lift backdrop-blur">
                {title && coords && (
                  <p className="mb-1 text-[12.5px] text-muted tabular">
                    {formatCoords(coords[1], coords[0])}
                  </p>
                )}
                {title && (
                  <p className="text-[30px] font-semibold leading-[1.05] tracking-[-0.015em] text-ink wdth-semi sm:text-[38px]">
                    {title}
                  </p>
                )}
                {hint && <p className="mt-1.5 text-[14px] text-muted">{hint}</p>}
              </div>
            )}
            {back && (
              <button
                type="button"
                onClick={back.onClick}
                className="pointer-events-auto mt-3 inline-flex items-center gap-1 rounded-lg border border-line bg-card py-1.5 pl-2 pr-3.5 text-[14px] font-medium text-ink shadow-lift backdrop-blur transition-colors hover:border-ink/30"
              >
                <BackIcon width={16} height={16} />
                {back.label}
              </button>
            )}
          </div>

          {showHelp && (
            // no celular, tudo isto fica no menu de opções da barra (nada por cima do globo)
            // fundo translúcido: o texto fica legível mesmo sobre o globo (tablet)
            <div className="hidden max-w-[17rem] rounded-lg bg-card/75 px-2.5 py-1.5 text-right text-[13.5px] leading-relaxed text-muted backdrop-blur-sm sm:block">
              <p>
                Arraste para girar, role para aproximar e clique num país. Pelo teclado, use a
                busca.
              </p>
              {spin && (
                <button
                  type="button"
                  onClick={spin.toggle}
                  aria-pressed={!spin.on}
                  className="pointer-events-auto mr-3 mt-1 text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-pin"
                >
                  {spin.on ? 'Pausar o giro' : 'Girar o planeta'}
                </button>
              )}
              {onLite && (
                <button
                  type="button"
                  onClick={onLite}
                  className="pointer-events-auto mt-1 text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-pin"
                >
                  Ver sem o 3D
                </button>
              )}
              <ThemePicker tone="light" className="pointer-events-auto ml-auto mt-2.5 flex w-fit" />
            </div>
          )}
        </footer>
      </div>
      {children}
    </div>
  );
}

/**
 * Celular: dica, giro, versão sem 3D e tema num menu da barra, em vez de um
 * bloco por cima do globo. Fecha com Esc, com toque fora ou escolhendo uma ação.
 */
function MobileOptions({
  hint,
  onLite,
  spin,
}: {
  hint: string;
  onLite?: (() => void) | null;
  spin?: { on: boolean; toggle: () => void } | null;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const action =
    'flex min-h-11 w-full items-center rounded-lg px-3 text-left text-[15px] text-ink hover:bg-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin';
  return (
    <div ref={box} className="shrink-0 sm:hidden">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="opcoes-globo"
        aria-label="Opções do globo"
        className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card/90 text-ink shadow-lift backdrop-blur focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin"
      >
        <OptionsIcon />
      </button>
      {open && (
        <div
          id="opcoes-globo"
          className="pointer-events-auto absolute inset-x-0 top-full z-10 mt-2 rounded-xl border border-line bg-card p-2 shadow-panel"
        >
          <p className="px-3 pb-2 pt-1 text-[14px] leading-relaxed text-muted">{hint}</p>
          {spin && (
            <button
              type="button"
              aria-pressed={!spin.on}
              onClick={() => {
                spin.toggle();
                setOpen(false);
              }}
              className={action}
            >
              {spin.on ? 'Pausar o giro' : 'Girar o planeta'}
            </button>
          )}
          {onLite && (
            <button type="button" onClick={onLite} className={action}>
              Ver sem o 3D
            </button>
          )}
          <div className="mt-1 flex items-center justify-between gap-3 border-t border-line px-3 pb-1 pt-3">
            <span className="text-[14px] text-muted">Tema</span>
            <ThemePicker />
          </div>
        </div>
      )}
    </div>
  );
}
