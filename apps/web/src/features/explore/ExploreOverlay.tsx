import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BackIcon, Mark } from '../../components/icons';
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
      <div className="flex h-full flex-col justify-between p-3 sm:p-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-1.5 pl-1 pt-1">
            <Link to="/" className="pointer-events-auto flex items-center gap-2 self-start">
              <Mark />
              <h1 className="text-[17px] font-bold tracking-[-0.01em] text-ink wdth-semi">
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
            <div className="max-w-[17rem] self-start rounded-xl bg-card/85 px-3 py-2 text-[13.5px] leading-relaxed text-muted shadow-lift backdrop-blur sm:self-auto sm:bg-transparent sm:p-0 sm:text-right sm:shadow-none sm:backdrop-blur-none">
              <p className="hidden sm:block">
                Arraste para girar, role para aproximar e clique num país. Pelo teclado, use a
                busca.
              </p>
              <p className="sm:hidden">Arraste para girar e toque num país.</p>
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
              <ThemePicker
                tone="light"
                className="pointer-events-auto mt-2.5 inline-flex sm:ml-auto sm:flex sm:w-fit"
              />
            </div>
          )}
        </footer>
      </div>
      {children}
    </div>
  );
}
