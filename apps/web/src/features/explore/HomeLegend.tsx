import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LIVE_ROOM } from '@pf/shared';
import { competitionPath, minigamesPath } from '../../app/routes';
import { MINIGAMES_ON } from '../../app/features';
import { ChevronRight } from '../../components/icons';
import { acronym, Logo } from '../../components/Logo';
import { useApi } from '../../hooks/useApi';
import { useLiveVersion } from '../../hooks/useLive';
import { api } from '../../services/api';

const chip =
  'pointer-events-auto inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-[13.5px] text-ink transition-colors hover:border-ink/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin';

/**
 * Legenda do planeta na tela inicial, como a caixa de legenda de um mapa: o que
 * fazer aqui, o que está ao vivo e os atalhos para campeonatos e minijogos.
 */
export function HomeLegend({ favorites }: { favorites?: ReactNode }) {
  const liveVersion = useLiveVersion(LIVE_ROOM, ['score:update', 'status:update']);
  const live = useApi(`live-legend:${liveVersion}`, (s) => api.live(s));
  const competitions = useApi('competitions', (s) => api.competitions(s));
  const liveCount = live.data?.length ?? 0;

  return (
    <div className="flex flex-col items-start gap-3">
      {favorites}
      <section
        aria-labelledby="legenda-titulo"
        className="pointer-events-auto w-full max-w-[26rem] rounded-2xl border border-card/60 bg-card/90 px-4 py-3.5 shadow-lift backdrop-blur sm:px-5 sm:py-4"
      >
        <p className="text-[12.5px] text-muted">Legenda</p>
        <h2
          id="legenda-titulo"
          className="mt-0.5 text-[21px] font-semibold leading-tight tracking-[-0.01em] text-ink wdth-semi sm:text-[24px]"
        >
          O futebol do planeta, no mapa
        </h2>
        <p className="mt-1 hidden text-[14px] leading-relaxed text-muted sm:block">
          Cada alfinete é um estádio. Escolha um país para ver as regiões, os estádios e as
          partidas.
        </p>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          <li>
            <Link to={liveCount ? '/live' : '/agenda'} className={chip}>
              <span
                className={`h-2 w-2 rounded-full ${liveCount ? 'bg-pin' : 'bg-faint'}`}
                aria-hidden
              />
              {liveCount ? `${liveCount} ao vivo agora` : 'Jogos'}
            </Link>
          </li>
          {(competitions.data ?? []).slice(0, 4).map((c) => (
            <li key={c.id} className="hidden sm:block">
              <Link to={competitionPath(c.id)} className={chip}>
                <Logo src={c.logoUrl} fallback={acronym(c.name)} size={18} />
                {c.name}
              </Link>
            </li>
          ))}
          {MINIGAMES_ON && (
            <li>
              <Link to={minigamesPath()} className={chip}>
                Minijogos
                <ChevronRight width={14} height={14} className="text-faint" />
              </Link>
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
